#!/usr/bin/env node
/**
 * ① 파일 샤드(server/data/config/docs/*.json) → PostgreSQL(admin/mobile_config_docs)
 * 실행 위치: 프로젝트 루트에서 (예: cd /var/www/ilkkun-api && node server/scripts/import-file-config-shards-to-pg.mjs)
 * 필요: .env 에 ILKKUN_DATABASE_URL 또는 DATABASE_URL
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const SHARD_DIR = path.join(DATA_DIR, 'config', 'docs');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

function parseDocIdForRemoteDb(docId) {
  const parts = String(docId || '')
    .trim()
    .split('.')
    .filter(Boolean);
  if (parts.length < 2) return null;
  const realm = parts[0].toLowerCase();
  if (realm !== 'admin' && realm !== 'mobile') return null;
  const titleKey = parts[1];
  const docKey = parts.length > 2 ? parts.slice(2).join('.') : 'main';
  const tk = /^[a-z][a-z0-9_-]{0,100}$/;
  const dk = /^[a-z0-9][a-z0-9_.-]{0,120}$/;
  if (!tk.test(titleKey) || !dk.test(docKey)) return null;
  return { realm, titleKey, docKey };
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-config-shards] ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 필요합니다.');
    process.exit(1);
  }
  let names;
  try {
    names = await fs.readdir(SHARD_DIR);
  } catch (e) {
    console.error('[import-config-shards] 샤드 폴더 없음:', SHARD_DIR, e.message);
    process.exit(0);
  }
  const jsons = names.filter((n) => n.endsWith('.json') && !n.endsWith('.tmp'));
  if (jsons.length === 0) {
    console.log('[import-config-shards] 가져올 .json 없음:', SHARD_DIR);
    process.exit(0);
  }
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  let ok = 0;
  let skip = 0;
  for (const name of jsons) {
    const docId = decodeURIComponent(name.slice(0, -5));
    let env;
    try {
      const raw = await fs.readFile(path.join(SHARD_DIR, name), 'utf8');
      env = JSON.parse(raw);
    } catch (e) {
      console.warn('[import-config-shards] skip read', name, e.message);
      skip += 1;
      continue;
    }
    if (!env || typeof env !== 'object' || typeof env.id !== 'string') {
      console.warn('[import-config-shards] skip invalid envelope', docId);
      skip += 1;
      continue;
    }
    const p = parseDocIdForRemoteDb(docId);
    if (!p) {
      console.warn('[import-config-shards] skip docId (DB 규칙 불일치)', docId);
      skip += 1;
      continue;
    }
    const table = p.realm === 'admin' ? 'admin_config_docs' : 'mobile_config_docs';
    try {
      await pool.query(
        `INSERT INTO ${table} (title_key, doc_key, body, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (title_key, doc_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [p.titleKey, p.docKey, JSON.stringify(env)],
      );
      ok += 1;
      console.log('[import-config-shards] OK', docId);
    } catch (e) {
      console.error('[import-config-shards] DB error', docId, e.message);
      skip += 1;
    }
  }
  await pool.end();
  console.log(`[import-config-shards] 완료: ${ok}건 반영, ${skip}건 스킵/실패`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
