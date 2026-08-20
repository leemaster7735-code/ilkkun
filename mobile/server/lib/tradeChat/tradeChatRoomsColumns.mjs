/**
 * trade_chat_rooms / mobile_trade_chat_rooms_by_domain 정규화 컬럼 투영.
 * 마이그레이션: server/migrations/034_trade_chat_rooms_columns.sql
 */

import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';

let tradeChatColumnsReadyCache = null;
let tradeChatColumnsReadyAt = 0;
const READY_TTL_MS = 60_000;

function parseIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * @param {Record<string, unknown>} bucket
 */
export function projectTradeChatRoomColumns(bucket) {
  const b = bucket && typeof bucket === 'object' ? bucket : {};
  const meta = b.meta && typeof b.meta === 'object' ? b.meta : {};
  const messages = Array.isArray(b.messages) ? b.messages : [];
  let likeCount = 0;
  if (Array.isArray(b.likes)) likeCount = b.likes.length;
  else if (b.likes && typeof b.likes === 'object') likeCount = Object.keys(b.likes).length;
  else {
    const n = Number(b.likes);
    if (Number.isFinite(n)) likeCount = Math.trunc(n);
  }
  let lastMessageAt = null;
  if (messages.length > 0) {
    const last = messages[messages.length - 1];
    if (last && typeof last === 'object') {
      lastMessageAt = parseIsoDate(last.createdAt || last.at || last.ts);
    }
  }
  return {
    listingId: String(meta.listingId || b.listingId || '').trim() || null,
    buyerUserId: String(meta.buyerUserId || b.buyerUserId || '')
      .trim()
      .toLowerCase() || null,
    sellerSideId: String(meta.sellerSideId || b.sellerSideId || '').trim() || null,
    categoryLabel:
      String(meta.categoryLabel || meta.category || b.categoryLabel || '').trim() || null,
    messageCount: messages.length,
    likeCount,
    lastMessageAt,
  };
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 * @param {'by_domain' | 'flat'} mode
 */
export async function tradeChatRoomsColumnsReady(
  pool = getRemoteConfigPool(),
  mode = 'by_domain',
) {
  const now = Date.now();
  if (tradeChatColumnsReadyCache != null && now - tradeChatColumnsReadyAt < READY_TTL_MS) {
    return tradeChatColumnsReadyCache;
  }
  if (!pool) {
    tradeChatColumnsReadyCache = false;
    tradeChatColumnsReadyAt = now;
    return false;
  }
  const table =
    mode === 'flat' ? 'trade_chat_rooms' : 'mobile_trade_chat_rooms_by_domain';
  try {
    if (!(await tableExists(pool, table))) {
      tradeChatColumnsReadyCache = false;
      tradeChatColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = $1
         AND column_name = 'listing_id'
       LIMIT 1`,
      [table],
    );
    tradeChatColumnsReadyCache = rows.length > 0;
  } catch {
    tradeChatColumnsReadyCache = false;
  }
  tradeChatColumnsReadyAt = now;
  return tradeChatColumnsReadyCache;
}

export function clearTradeChatRoomsColumnsReadyCache() {
  tradeChatColumnsReadyCache = null;
  tradeChatColumnsReadyAt = 0;
}
