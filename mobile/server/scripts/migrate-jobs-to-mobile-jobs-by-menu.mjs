#!/usr/bin/env node
/**
 * jobs -> mobile_jobs_by_menu 분리 이관
 *
 * Usage:
 *   node server/scripts/migrate-jobs-to-mobile-jobs-by-menu.mjs
 *   FORCE=1 node server/scripts/migrate-jobs-to-mobile-jobs-by-menu.mjs
 */
import 'dotenv/config';
import pg from 'pg';
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';

const MENU_KEYS = ['recruit', 'search', 'daily', 'alba', 'match', 'storeTransfer', 'closeout', 'errand'];

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

function jobToMenuKey(job) {
  const category = String(job?.category || '').trim();
  if (category === '구인') return 'recruit';
  if (category === '구직') return 'search';
  if (category === '일당') return 'daily';
  if (category === '아르바이트') return 'alba';
  if (category === '진행내역' || category === '매칭내역') return 'match';
  if (category === '부동산' || category === '매장 양도양수') return 'storeTransfer';
  if (category === '폐업제품') return 'closeout';
  if (category === '상점임대' || category === '점포임대' || category === '상가임대') return 'storeTransfer';
  if (isErrandCategoryRow(job)) return 'errand';
  const page = String(job?.page || '').trim().toLowerCase();
  if (MENU_KEYS.includes(page)) return page;
  return 'recruit';
}

function jobFromRow(row) {
  let b = row?.body;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  return b && typeof b === 'object' ? b : null;
}

async function main() {
  const url = dsn();
  if (!url) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const has = await pool.query(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema='public' AND table_name='mobile_jobs_by_menu'
      ) AS ok`,
    );
    if (!has.rows[0]?.ok) {
      throw new Error('mobile_jobs_by_menu table not found. Apply migration first.');
    }
    const force = String(process.env.FORCE || '').trim() === '1';
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM mobile_jobs_by_menu');
    const n = Number(count.rows[0]?.n || 0);
    if (n > 0 && !force) {
      console.log(`[migrate-jobs-by-menu] already has ${n} rows. Use FORCE=1 to overwrite.`);
      return;
    }
    const { rows } = await pool.query('SELECT id, body, updated_at FROM jobs ORDER BY updated_at DESC, id DESC');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM mobile_jobs_by_menu');
      let ok = 0;
      for (const row of rows) {
        const job = jobFromRow(row);
        if (!job) continue;
        const id = String(job.id || row.id || '').trim();
        if (!id) continue;
        const menuKey = jobToMenuKey(job);
        await client.query(
          `INSERT INTO mobile_jobs_by_menu (menu_key, id, body, updated_at)
           VALUES ($1, $2, $3::jsonb, $4)`,
          [menuKey, id, JSON.stringify(job), row.updated_at || new Date()],
        );
        ok += 1;
      }
      await client.query('COMMIT');
      console.log(`[migrate-jobs-by-menu] done: ${ok} rows`);
    } catch (e) {
      try {
        await client.query('ROLLBACK');
      } catch {}
      throw e;
    } finally {
      client.release();
    }
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

