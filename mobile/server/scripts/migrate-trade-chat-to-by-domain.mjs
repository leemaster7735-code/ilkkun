#!/usr/bin/env node
/**
 * trade_chat_rooms -> mobile_trade_chat_rooms_by_domain 이관
 * Usage:
 *   node server/scripts/migrate-trade-chat-to-by-domain.mjs
 *   FORCE=1 node server/scripts/migrate-trade-chat-to-by-domain.mjs
 */
import 'dotenv/config';
import pg from 'pg';

const DOMAIN_KEYS = ['recruit','search','daily','alba','match','storeTransfer','closeout','errand','community','chat','general'];

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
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

function toDomain(roomKey, bucket) {
  const b = bucket && typeof bucket === 'object' ? bucket : {};
  const explicit = String(
    b.domainKey || b.pageKey || b.page || b.matchSourcePage || b.channel || b.category || '',
  ).trim().toLowerCase();
  if (DOMAIN_KEYS.includes(explicit)) return explicit;
  const rk = String(roomKey || '').trim().toLowerCase();
  const first = rk.split(/[:|/]/)[0];
  if (DOMAIN_KEYS.includes(first)) return first;
  return 'chat';
}

async function main() {
  const url = dsn();
  if (!url) throw new Error('ILKKUN_DATABASE_URL or DATABASE_URL required');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const has = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema='public' AND table_name='mobile_trade_chat_rooms_by_domain'
      ) AS ok`,
    );
    if (!has.rows[0]?.ok) throw new Error('mobile_trade_chat_rooms_by_domain table not found');
    const force = String(process.env.FORCE || '').trim() === '1';
    const cnt = await pool.query('SELECT COUNT(*)::int AS n FROM mobile_trade_chat_rooms_by_domain');
    const n = Number(cnt.rows[0]?.n || 0);
    if (n > 0 && !force) {
      console.log(`[migrate-trade-by-domain] already has ${n} rows. Use FORCE=1 to overwrite.`);
      return;
    }
    const { rows } = await pool.query('SELECT room_key, body, updated_at FROM trade_chat_rooms');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM mobile_trade_chat_rooms_by_domain');
      let ok = 0;
      for (const row of rows) {
        const body = parseBody(row.body);
        if (!body || typeof body !== 'object') continue;
        const roomKey = String(row.room_key || '').trim();
        if (!roomKey) continue;
        const domain = toDomain(roomKey, body);
        await client.query(
          `INSERT INTO mobile_trade_chat_rooms_by_domain (domain_key, room_key, body, updated_at)
           VALUES ($1, $2, $3::jsonb, $4)`,
          [domain, roomKey, JSON.stringify(body), row.updated_at || new Date()],
        );
        ok += 1;
      }
      await client.query('COMMIT');
      console.log(`[migrate-trade-by-domain] done: ${ok} rows`);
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

