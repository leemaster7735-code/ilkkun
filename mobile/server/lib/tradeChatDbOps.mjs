import { getRemoteConfigPool, jobFromPgRow, assertDbOnlyMode } from './dbUtils.mjs';
import { toTradeDomainKey } from './commonUtils.mjs';
import { isMemberTradeChatRoomKey } from './tradeChatRoomKeyRules.mjs';
import {
  projectTradeChatRoomColumns,
  tradeChatRoomsColumnsReady,
} from './tradeChat/tradeChatRoomsColumns.mjs';

async function useByDomain(pool) {
  try {
    const { rows: modeRows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'mobile_trade_chat_rooms_by_domain'
       ) AS ok`,
    );
    return !!modeRows[0]?.ok;
  } catch {
    return false;
  }
}

function tradeColumnParams(cols) {
  return [
    cols.listingId,
    cols.buyerUserId,
    cols.sellerSideId,
    cols.categoryLabel,
    cols.messageCount,
    cols.likeCount,
    cols.lastMessageAt,
  ];
}

export async function readTradeChatFromPostgres() {
  const pool = getRemoteConfigPool();
  if (!pool) return {};
  const byDomain = await useByDomain(pool);
  const { rows } = byDomain
    ? await pool.query('SELECT domain_key, room_key, body FROM mobile_trade_chat_rooms_by_domain')
    : await pool.query('SELECT room_key, body FROM trade_chat_rooms');
  const out = {};
  for (const row of rows) {
    const bucket = jobFromPgRow({ body: row.body });
    if (bucket && typeof bucket === 'object') {
      out[String(row.room_key)] = bucket;
    }
  }
  return out;
}

/** 관리자 상세·공개방 등 단일 roomKey 조회 — 전체 테이블 스캔 방지(지연·pending 완화) */
export async function readTradeChatRoomBucketFromPostgres(roomKey) {
  const pool = getRemoteConfigPool();
  if (!pool) return undefined;
  const rk = String(roomKey || '').trim();
  if (!rk) return undefined;
  const byDomain = await useByDomain(pool);
  const { rows } = byDomain
    ? await pool.query('SELECT body FROM mobile_trade_chat_rooms_by_domain WHERE room_key = $1 LIMIT 1', [rk])
    : await pool.query('SELECT body FROM trade_chat_rooms WHERE room_key = $1 LIMIT 1', [rk]);
  if (!rows.length) return undefined;
  const bucket = jobFromPgRow({ body: rows[0].body });
  return bucket && typeof bucket === 'object' ? bucket : undefined;
}

/** rooms 객체 전체를 한 트랜잭션으로 교체 (파일 trade-chat-rooms.json 과 동일 의미) */
export async function writeTradeChatToPostgres(rooms) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[trade-chat] PostgreSQL pool 없음');
  const byDomain = await useByDomain(pool);
  const colsReady = await tradeChatRoomsColumnsReady(pool, byDomain ? 'by_domain' : 'flat');
  const obj = rooms && typeof rooms === 'object' ? rooms : {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (byDomain) {
      await client.query('DELETE FROM mobile_trade_chat_rooms_by_domain');
      for (const [roomKey, bucket] of Object.entries(obj)) {
        if (!bucket || typeof bucket !== 'object') continue;
        const rk = String(roomKey).trim();
        if (!rk) continue;
        const domainKey = toTradeDomainKey(rk, bucket);
        const cols = projectTradeChatRoomColumns(bucket);
        if (colsReady) {
          await client.query(
            `INSERT INTO mobile_trade_chat_rooms_by_domain (
               domain_key, room_key, body, updated_at,
               listing_id, buyer_user_id, seller_side_id, category_label,
               message_count, like_count, last_message_at
             ) VALUES (
               $1, $2, $3::jsonb, now(),
               $4, $5, $6, $7, $8, $9, COALESCE(now(), $10)
             )`,
            [domainKey, rk, JSON.stringify(bucket), ...tradeColumnParams(cols)],
          );
        } else {
          await client.query(
            'INSERT INTO mobile_trade_chat_rooms_by_domain (domain_key, room_key, body, updated_at) VALUES ($1, $2, $3::jsonb, now())',
            [domainKey, rk, JSON.stringify(bucket)],
          );
        }
      }
      await client.query('COMMIT');
      return;
    }
    await client.query('DELETE FROM trade_chat_rooms');
    for (const [roomKey, bucket] of Object.entries(obj)) {
      if (!bucket || typeof bucket !== 'object') continue;
      const rk = String(roomKey).trim();
      if (!rk) continue;
      const domainKey = toTradeDomainKey(rk, bucket);
      const cols = projectTradeChatRoomColumns(bucket);
      if (colsReady) {
        await client.query(
          `INSERT INTO trade_chat_rooms (
             room_key, body, updated_at, domain_key,
             listing_id, buyer_user_id, seller_side_id, category_label,
             message_count, like_count, last_message_at
           ) VALUES (
             $1, $2::jsonb, now(), $3,
             $4, $5, $6, $7, $8, $9, COALESCE(now(), $10)
           )`,
          [rk, JSON.stringify(bucket), domainKey, ...tradeColumnParams(cols)],
        );
      } else {
        await client.query(
          'INSERT INTO trade_chat_rooms (room_key, body, updated_at) VALUES ($1, $2::jsonb, now())',
          [rk, JSON.stringify(bucket)],
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

export async function upsertTradeChatRoomBucket(roomKey, bucket) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[trade-chat] PostgreSQL pool 없음');
  const rk = String(roomKey || '').trim();
  if (!rk || !bucket || typeof bucket !== 'object') return;
  if (!isMemberTradeChatRoomKey(rk)) {
    console.warn('[trade-chat] upsert skipped — member 1:1 roomKey only:', rk.slice(0, 80));
    return;
  }
  const byDomain = await useByDomain(pool);
  const colsReady = await tradeChatRoomsColumnsReady(pool, byDomain ? 'by_domain' : 'flat');
  const body = JSON.stringify(bucket);
  const cols = projectTradeChatRoomColumns(bucket);
  if (byDomain) {
    const domainKey = toTradeDomainKey(rk, bucket);
    if (colsReady) {
      await pool.query(
        `INSERT INTO mobile_trade_chat_rooms_by_domain (
           domain_key, room_key, body, updated_at,
           listing_id, buyer_user_id, seller_side_id, category_label,
           message_count, like_count, last_message_at
         ) VALUES (
           $1, $2, $3::jsonb, now(),
           $4, $5, $6, $7, $8, $9, COALESCE(now(), $10)
         )
         ON CONFLICT (domain_key, room_key)
         DO UPDATE SET
           body = EXCLUDED.body,
           updated_at = now(),
           listing_id = EXCLUDED.listing_id,
           buyer_user_id = EXCLUDED.buyer_user_id,
           seller_side_id = EXCLUDED.seller_side_id,
           category_label = EXCLUDED.category_label,
           message_count = EXCLUDED.message_count,
           like_count = EXCLUDED.like_count,
           last_message_at = EXCLUDED.last_message_at`,
        [domainKey, rk, body, ...tradeColumnParams(cols)],
      );
      return;
    }
    await pool.query(
      `INSERT INTO mobile_trade_chat_rooms_by_domain (domain_key, room_key, body, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (domain_key, room_key)
       DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
      [domainKey, rk, body],
    );
    return;
  }
  if (colsReady) {
    const domainKey = toTradeDomainKey(rk, bucket);
    await pool.query(
      `INSERT INTO trade_chat_rooms (
         room_key, body, updated_at, domain_key,
         listing_id, buyer_user_id, seller_side_id, category_label,
         message_count, like_count, last_message_at
       ) VALUES (
         $1, $2::jsonb, now(), $3,
         $4, $5, $6, $7, $8, $9, COALESCE(now(), $10)
       )
       ON CONFLICT (room_key)
       DO UPDATE SET
         body = EXCLUDED.body,
         updated_at = now(),
         domain_key = EXCLUDED.domain_key,
         listing_id = EXCLUDED.listing_id,
         buyer_user_id = EXCLUDED.buyer_user_id,
         seller_side_id = EXCLUDED.seller_side_id,
         category_label = EXCLUDED.category_label,
         message_count = EXCLUDED.message_count,
         like_count = EXCLUDED.like_count,
         last_message_at = EXCLUDED.last_message_at`,
      [rk, body, domainKey, ...tradeColumnParams(cols)],
    );
    return;
  }
  await pool.query(
    `INSERT INTO trade_chat_rooms (room_key, body, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (room_key)
     DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
    [rk, body],
  );
}

export async function readTradeChatStore() {
  assertDbOnlyMode('trade-chat read');
  return await readTradeChatFromPostgres();
}

export async function writeTradeChatStore(rooms) {
  assertDbOnlyMode('trade-chat write');
  return writeTradeChatToPostgres(rooms);
}
