#!/usr/bin/env node
/**
 * registration-pending.json, registration-accounts.json, member-notifications.json
 * -> PostgreSQL registration_docs
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const PENDING = path.join(DATA_DIR, 'registration-pending.json');
const ACCOUNTS = path.join(DATA_DIR, 'registration-accounts.json');
const NOTIFICATIONS = path.join(DATA_DIR, 'member-notifications.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function readUtf8(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-registration] DATABASE_URL required');
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  let n = 0;

  const pendRaw = await readUtf8(PENDING);
  if (pendRaw) {
    const arr = JSON.parse(pendRaw);
    if (Array.isArray(arr) && arr.length >= 0) {
      await pool.query(
        `INSERT INTO registration_docs (doc_key, body, updated_at)
         VALUES ('pending', $1::jsonb, now())
         ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [JSON.stringify(arr)],
      );
      n += 1;
      console.log('[import-registration] pending:', arr.length, 'rows');
    }
  }

  const accRaw = await readUtf8(ACCOUNTS);
  if (accRaw) {
    const j = JSON.parse(accRaw);
    const body = j && typeof j === 'object' && j.users && typeof j.users === 'object' ? j : { users: {} };
    await pool.query(
      `INSERT INTO registration_docs (doc_key, body, updated_at)
       VALUES ('accounts', $1::jsonb, now())
       ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [JSON.stringify(body)],
    );
    n += 1;
    console.log('[import-registration] accounts: users', Object.keys(body.users || {}).length, 'keys');
  }

  const notRaw = await readUtf8(NOTIFICATIONS);
  if (notRaw) {
    const j = JSON.parse(notRaw);
    const by =
      j && typeof j === 'object' && j.byLoginId && typeof j.byLoginId === 'object' ? j.byLoginId : {};
    const body = { version: 1, byLoginId: by };
    await pool.query(
      `INSERT INTO registration_docs (doc_key, body, updated_at)
       VALUES ('notifications', $1::jsonb, now())
       ON CONFLICT (doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [JSON.stringify(body)],
    );
    n += 1;
    console.log('[import-registration] notifications: loginId', Object.keys(by).length, 'keys');
  }

  await pool.end();
  if (n === 0) {
    console.log('[import-registration] no JSON files to import - skip');
  } else {
    console.log('[import-registration] done:', n, 'doc(s)');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
