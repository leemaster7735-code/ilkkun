#!/usr/bin/env node
/**
 * address_cache 테이블 마이그레이션 (016) — psql 없이 Node `pg` 로 직접 실행.
 * .env 의 ILKKUN_DATABASE_URL 사용.
 *
 *   cd mobile && npm run migrate:geocode-cache
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.join(__dirname, '..', '..');
dotenv.config({ path: path.join(mobileRoot, '.env') });
dotenv.config({ path: path.join(mobileRoot, '.env.local') });

const dbUrl = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
if (!dbUrl) {
  console.error('[migrate:geocode-cache] ILKKUN_DATABASE_URL not found in .env');
  console.error('  Run: npm run apply:dot-env  (then edit the password line)');
  process.exit(1);
}

const sqlFile = path.join(__dirname, '..', 'migrations', '016_address_cache.sql');
const sql = fs.readFileSync(sqlFile, 'utf8');

const client = new pg.Client({ connectionString: dbUrl });

try {
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query(
    "SELECT to_regclass('public.address_cache') IS NOT NULL AS exists",
  );
  if (rows?.[0]?.exists) {
    console.log('[migrate:geocode-cache] OK: address_cache table is ready.');
    console.log('  Next: npm run server  (then: npm run test:geocode-cache)');
  } else {
    console.error('[migrate:geocode-cache] Table not found after migration.');
    process.exitCode = 1;
  }
} catch (e) {
  console.error('[migrate:geocode-cache] FAILED:', e?.message || e);
  if (String(e?.message || '').includes('password')) {
    console.error('  -> Wrong DB password in .env. Run: npm run reset:local-pg-pass');
  }
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
