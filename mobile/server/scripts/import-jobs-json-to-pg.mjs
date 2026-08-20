#!/usr/bin/env node
/**
 * jobs.json 배열 → PostgreSQL jobs 테이블 (일회 가져오기)
 * 실행: cd /var/www/ilkkun-api && node server/scripts/import-jobs-json-to-pg.mjs
 * 필요: ILKKUN_DATABASE_URL 또는 DATABASE_URL, 003_jobs_table.sql 적용 완료
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-jobs] DATABASE URL 필요');
    process.exit(1);
  }
  let raw;
  try {
    raw = await fs.readFile(JOBS_FILE, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      console.log('[import-jobs] jobs.json 없음 — 스킵');
      process.exit(0);
    }
    throw e;
  }
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || list.length === 0) {
    console.log('[import-jobs] 배열 비어 있음');
    process.exit(0);
  }
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  let ok = 0;
  let skip = 0;
  for (const job of list) {
    if (!job || typeof job !== 'object') {
      skip += 1;
      continue;
    }
    const id = String(job.id || '').trim();
    if (!id) {
      skip += 1;
      continue;
    }
    try {
      await pool.query(
        `INSERT INTO jobs (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [id, JSON.stringify(job)],
      );
      ok += 1;
    } catch (e) {
      console.warn('[import-jobs] skip', id, e.message);
      skip += 1;
    }
  }
  await pool.end();
  console.log(`[import-jobs] 완료: ${ok}건, ${skip}건 스킵`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
