#!/usr/bin/env node
/**
 * hourly-concurrent-peaks.json -> PostgreSQL hourly_concurrent_store (id=1)
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const FILE = path.join(DATA_DIR, 'hourly-concurrent-peaks.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-hourly-peaks] DATABASE_URL required');
    process.exit(1);
  }
  let raw;
  try {
    raw = await fs.readFile(FILE, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      console.log('[import-hourly-peaks] file missing - skip');
      process.exit(0);
    }
    throw e;
  }
  const j = JSON.parse(raw);
  if (!j || typeof j !== 'object') {
    console.log('[import-hourly-peaks] invalid JSON - skip');
    process.exit(0);
  }
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  await pool.query(
    `INSERT INTO hourly_concurrent_store (id, body, updated_at)
     VALUES (1, $1::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
    [JSON.stringify(j)],
  );
  await pool.end();
  console.log('[import-hourly-peaks] done');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
