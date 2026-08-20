#!/usr/bin/env node
/**
 * community_posts -> mobile_community_posts_by_category 이관
 * Usage:
 *   node server/scripts/migrate-community-to-by-category.mjs
 *   FORCE=1 node server/scripts/migrate-community-to-by-category.mjs
 */
import 'dotenv/config';
import pg from 'pg';

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

function categoryKey(raw) {
  return String(raw || '').trim() || '자유게시판';
}

function parseBody(v) {
  if (v == null) return null;
  if (typeof v === 'object') return v;
  try {
    return JSON.parse(String(v));
  } catch {
    return null;
  }
}

async function main() {
  const url = dsn();
  if (!url) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const has = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema='public' AND table_name='mobile_community_posts_by_category'
      ) AS ok`,
    );
    if (!has.rows[0]?.ok) throw new Error('mobile_community_posts_by_category table not found');
    const force = String(process.env.FORCE || '').trim() === '1';
    const cnt = await pool.query('SELECT COUNT(*)::int AS n FROM mobile_community_posts_by_category');
    const n = Number(cnt.rows[0]?.n || 0);
    if (n > 0 && !force) {
      console.log(`[migrate-community-by-category] already has ${n} rows. Use FORCE=1 to overwrite.`);
      return;
    }
    const { rows } = await pool.query('SELECT id, body, updated_at FROM community_posts ORDER BY updated_at DESC, id DESC');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM mobile_community_posts_by_category');
      let ok = 0;
      for (const row of rows) {
        const body = parseBody(row.body);
        if (!body || typeof body !== 'object') continue;
        const id = String(body.id || row.id || '').trim();
        if (!id) continue;
        await client.query(
          `INSERT INTO mobile_community_posts_by_category (category_key, id, body, updated_at)
           VALUES ($1, $2, $3::jsonb, $4)`,
          [categoryKey(body.category), id, JSON.stringify(body), row.updated_at || new Date()],
        );
        ok += 1;
      }
      await client.query('COMMIT');
      console.log(`[migrate-community-by-category] done: ${ok} rows`);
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

