#!/usr/bin/env node
/**
 * trade-chat-rooms.json → PostgreSQL trade_chat_rooms
 * 실행: cd 프로젝트루트 && node server/scripts/import-trade-chat-json-to-pg.mjs
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const FILE = path.join(DATA_DIR, 'trade-chat-rooms.json');

function dsn() {
  return String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

async function main() {
  const url = dsn();
  if (!url) {
    console.error('[import-trade-chat] DATABASE URL 필요');
    process.exit(1);
  }
  let raw;
  try {
    raw = await fs.readFile(FILE, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      console.log('[import-trade-chat] 파일 없음 — 스킵');
      process.exit(0);
    }
    throw e;
  }
  const j = JSON.parse(raw);
  const rooms = j?.rooms && typeof j.rooms === 'object' && !Array.isArray(j.rooms) ? j.rooms : {};
  const entries = Object.entries(rooms);
  if (entries.length === 0) {
    console.log('[import-trade-chat] rooms 비어 있음');
    process.exit(0);
  }
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  let ok = 0;
  let skip = 0;
  for (const [roomKey, bucket] of entries) {
    const rk = String(roomKey || '').trim();
    if (!rk || !bucket || typeof bucket !== 'object') {
      skip += 1;
      continue;
    }
    try {
      await pool.query(
        `INSERT INTO trade_chat_rooms (room_key, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (room_key) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
        [rk, JSON.stringify(bucket)],
      );
      ok += 1;
    } catch (e) {
      console.warn('[import-trade-chat] skip', rk, e.message);
      skip += 1;
    }
  }
  await pool.end();
  console.log(`[import-trade-chat] 완료: ${ok}건, ${skip}건 스킵`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
