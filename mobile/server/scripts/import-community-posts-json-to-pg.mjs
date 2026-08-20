#!/usr/bin/env node
/**
 * community-posts.json → PostgreSQL community_posts
 * 실행: cd /var/www/ilkkun-api && node server/scripts/import-community-posts-json-to-pg.mjs
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const FILE = path.join(DATA_DIR, 'community-posts.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-community] DATABASE URL 필요');
    process.exit(1);
  }
  let raw;
  try {
    raw = await fs.readFile(FILE, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      console.log('[import-community] 파일 없음 — 스킵');
      process.exit(0);
    }
    throw e;
  }
  const j = JSON.parse(raw);
  const posts = Array.isArray(j?.posts) ? j.posts : [];
  if (posts.length === 0) {
    console.log('[import-community] posts 비어 있음');
    process.exit(0);
  }
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  let ok = 0;
  let skip = 0;
  for (const p of posts) {
    if (!p || typeof p !== 'object') {
      skip += 1;
      continue;
    }
    const id = String(p.id || '').trim();
    if (!id) {
      skip += 1;
      continue;
    }
    try {
      await pool.query(
        `INSERT INTO community_posts (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [id, JSON.stringify(p)],
      );
      ok += 1;
    } catch (e) {
      console.warn('[import-community] skip', id, e.message);
      skip += 1;
    }
  }
  await pool.end();
  console.log(`[import-community] 완료: ${ok}건, ${skip}건 스킵`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
