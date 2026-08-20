#!/usr/bin/env node
/**
 * 레거시 jobs 에 저장된 userId / authorUserId 를 현재 로그인 체계(로그인 아이디)에 맞게 일괄 치환.
 *
 * 필요: PostgreSQL 의 `jobs`(body JSONB) 또는 로컬 `server/data/jobs.json`
 *
 * 사용 예 (한 쌍 치환, 실제 적용):
 *   MIGRATE_OWNER_FROM=oldlogin MIGRATE_OWNER_TO=newlogin node server/scripts/migrate-job-owner-login-ids.mjs
 *
 * 변경 내용 미리 보기만:
 *   DRY_RUN=1 MIGRATE_OWNER_FROM=a MIGRATE_OWNER_TO=b node server/scripts/migrate-job-owner-login-ids.mjs
 *
 * DB: ILKKUN_DATABASE_URL 또는 DATABASE_URL
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'server', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');

function norm(s) {
  return String(s ?? '')
    .trim()
    .toLowerCase();
}

function applyMapToJob(job, fromN, toRaw) {
  if (!job || typeof job !== 'object') return { changed: false, job };
  let changed = false;
  const next = { ...job };
  if (norm(next.userId) === fromN && fromN) {
    next.userId = toRaw;
    changed = true;
  }
  if (norm(next.authorUserId) === fromN && fromN) {
    next.authorUserId = toRaw;
    changed = true;
  }
  return { changed, job: next };
}

async function migrateJsonFile(fromN, toRaw, dry) {
  let raw;
  try {
    raw = await fs.readFile(JOBS_FILE, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      console.log('[migrate] skip file: missing', JOBS_FILE);
      return 0;
    }
    throw e;
  }
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) {
    console.error('[migrate] jobs.json 은 배열이어야 합니다.');
    process.exit(1);
  }
  let n = 0;
  const out = list.map((job) => {
    const r = applyMapToJob(job, fromN, toRaw);
    if (r.changed) n += 1;
    return r.job;
  });
  console.log(`[migrate] file mode: matched ${n} job(s) (normalize compare)`);
  if (!dry && n > 0) {
    const tmp = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
    await fs.rename(tmp, JOBS_FILE);
    console.log('[migrate] wrote', JOBS_FILE);
  }
  return n;
}

async function migratePostgres(pool, fromN, toRaw, dry) {
  const { rows } = await pool.query(
    'SELECT id, body FROM jobs ORDER BY updated_at DESC NULLS LAST, id DESC',
  );
  let n = 0;
  for (const row of rows) {
    let b = row.body;
    if (typeof b === 'string') {
      try {
        b = JSON.parse(b);
      } catch {
        continue;
      }
    }
    if (!b || typeof b !== 'object') continue;
    const r = applyMapToJob(b, fromN, toRaw);
    if (!r.changed) continue;
    n += 1;
    if (!dry) {
      await pool.query(`UPDATE jobs SET body = $1::jsonb, updated_at = now() WHERE id = $2`, [
        JSON.stringify(r.job),
        row.id,
      ]);
    }
  }
  console.log(`[migrate] postgres: updated ${n} row(s) (${dry ? 'DRY_RUN' : 'applied'})`);
  return n;
}

async function main() {
  const from = String(process.env.MIGRATE_OWNER_FROM || '').trim();
  const toRaw = String(process.env.MIGRATE_OWNER_TO ?? '').trim();
  const dry = String(process.env.DRY_RUN || '').trim() === '1';
  if (!from || !toRaw) {
    console.error('[migrate] MIGRATE_OWNER_FROM 및 MIGRATE_OWNER_TO 를 설정하세요.');
    process.exit(2);
  }
  const fromN = norm(from);
  console.log('[migrate]', { from, to: toRaw, fromNormalized: fromN, dry });

  const dsn = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (dsn) {
    const pool = new pg.Pool({ connectionString: dsn, max: 4 });
    try {
      await migratePostgres(pool, fromN, toRaw, dry);
    } finally {
      await pool.end();
    }
  } else {
    await migrateJsonFile(fromN, toRaw, dry);
  }

  console.log('[migrate] done. Node 재시작 후 PATCH/DELETE 를 다시 확인하세요.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
