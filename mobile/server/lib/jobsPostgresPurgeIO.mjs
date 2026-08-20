/**
 * 운영 PG jobs 저장소 — purge 스크립트·배치가 index.mjs 와 동일 경로로 읽기/삭제.
 * (예전 purge 는 legacy `jobs` 만 봐서 mobile_jobs_* 에 MH 가 남는 버그)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';
import { jobToMenuKey, allJobsIsolationTables } from './jobToMenuKey.mjs';
import { resolvePhysicalJobsTable } from './listingTableResolve.mjs';
import { equivalentIsolationTables } from './menuCanonical.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const MOBILE_JOBS_ISOLATION_TABLES = allJobsIsolationTables();
const PG_UNDEFINED_TABLE = '42P01';

async function queryTableMaybeMissing(queryable, sql, params) {
  try {
    return params === undefined ? await queryable.query(sql) : await queryable.query(sql, params);
  } catch (e) {
    if (e?.code === PG_UNDEFINED_TABLE) return { rows: [] };
    throw e;
  }
}

let storageProbe = null;

export function loadServerEnv() {
  const candidates = [
    path.join(REPO_ROOT, '.env'),
    path.join(REPO_ROOT, 'server', '.env'),
    path.join(REPO_ROOT, 'deploy', '.env'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) dotenv.config({ path: p, override: true });
  }
}

export function getDbUrl() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

export function createJobsPool(connectionString) {
  return new pg.Pool({ connectionString, max: 5 });
}

function jobFromPgRow(row) {
  let b = row?.body;
  if (b && typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  if (!b || typeof b !== 'object') return null;
  const id = String(b.id ?? row?.id ?? '').trim();
  return id ? { ...b, id: b.id ?? row.id } : b;
}

async function tableExists(pool, tableName) {
  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS ok`,
    [tableName],
  );
  return !!rows[0]?.ok;
}

async function viewExists(pool, viewName) {
  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.views
       WHERE table_schema = 'public' AND table_name = $1
     ) AS ok`,
    [viewName],
  );
  return !!rows[0]?.ok;
}

async function detectStorage(pool) {
  if (storageProbe) return storageProbe;
  const hasUnified = await viewExists(pool, 'mobile_jobs_unified_v');
  const hasByMenu = await tableExists(pool, 'mobile_jobs_by_menu');
  const hasLegacy = await tableExists(pool, 'jobs');
  const hasIsolation =
    hasUnified ||
    (await tableExists(pool, 'mobile_jobs_guin')) ||
    (await tableExists(pool, 'mobile_jobs_recruit'));
  storageProbe = {
    isolation: hasIsolation,
    byMenu: hasByMenu,
    legacy: hasLegacy,
    unified: hasUnified,
  };
  return storageProbe;
}

/** index.mjs `readJobsFromPostgres` 와 동일 소스 */
export async function readAllJobsFromPg(pool) {
  const mode = await detectStorage(pool);
  if (mode.isolation && mode.unified) {
    const { rows } = await pool.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_unified_v
       ORDER BY updated_at DESC, menu_key ASC, id DESC`,
    );
    const out = [];
    const seen = new Set();
    for (const row of rows) {
      const j = jobFromPgRow(row);
      if (!j) continue;
      const id = String(j.id ?? '').trim();
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      if (!j.page || String(j.page).trim() === '') j.page = String(row.menu_key || '');
      out.push(j);
    }
    return out;
  }
  if (mode.byMenu) {
    const { rows } = await pool.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_by_menu
       ORDER BY updated_at DESC, menu_key ASC, id DESC`,
    );
    const out = [];
    const seen = new Set();
    for (const row of rows) {
      const j = jobFromPgRow(row);
      if (!j) continue;
      const id = String(j.id ?? '').trim();
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      if (!j.page || String(j.page).trim() === '') j.page = String(row.menu_key || '');
      out.push(j);
    }
    return out;
  }
  if (mode.legacy) {
    const { rows } = await pool.query(
      'SELECT id, body, updated_at FROM jobs ORDER BY updated_at DESC, id DESC',
    );
    return rows.map((row) => jobFromPgRow(row)).filter(Boolean);
  }
  return [];
}

/** index.mjs `deleteJobFromPostgres` 와 동일 */
export async function deleteJobFromPg(pool, id, opts = {}) {
  const jobId = String(id || '').trim();
  if (!jobId) return;
  const mode = await detectStorage(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (mode.isolation) {
      if (opts.menuKey) {
        const tn = await resolvePhysicalJobsTable(opts.menuKey, pool);
        await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [jobId]);
      } else {
        for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
          await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [jobId]);
        }
      }
    }
    if (mode.byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu WHERE id = $1', [jobId]);
    }
    if (mode.legacy) {
      await client.query('DELETE FROM jobs WHERE id = $1', [jobId]);
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

/** index.mjs `upsertJobToPostgres` 와 동일 */
export async function upsertJobToPg(pool, job, opts = {}) {
  if (!job || typeof job !== 'object') return;
  const id = String(job.id || '').trim();
  if (!id) return;
  const mode = await detectStorage(pool);
  const menuKey = jobToMenuKey(job);
  const targetIsolationTable = await resolvePhysicalJobsTable(menuKey, pool);
  const bodyJson = JSON.stringify(job);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (mode.isolation) {
      if (opts.oldMenuKey && opts.oldMenuKey !== menuKey) {
        const keep = equivalentIsolationTables(targetIsolationTable);
        for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
          if (keep.has(tn)) continue;
          await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [id]);
        }
      }
      await client.query(
        `INSERT INTO ${targetIsolationTable} (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
    if (mode.byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu WHERE id = $1', [id]);
      await client.query(
        `INSERT INTO mobile_jobs_by_menu (menu_key, id, body, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (menu_key, id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [menuKey, id, bodyJson],
      );
    }
    if (mode.legacy) {
      await client.query(
        `INSERT INTO jobs (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

export async function countMatchHistoryInPg(pool) {
  const list = await readAllJobsFromPg(pool);
  return list.filter((j) => j && j.isMatchHistory === true).length;
}

export async function describeJobsStorage(pool) {
  return detectStorage(pool);
}

/** 테스트·초기화 — 활성 jobs 저장소 전부 비움 (격리·by_menu·legacy) */
export async function deleteAllJobsFromPg(pool) {
  const mode = await detectStorage(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (mode.isolation) {
      for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
        await client.query(`DELETE FROM ${tn}`);
      }
    }
    if (mode.byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu');
    }
    if (mode.legacy) {
      await client.query('DELETE FROM jobs');
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}
