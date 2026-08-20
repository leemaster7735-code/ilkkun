/**
 * 매칭 1:1 채팅 — roomKey 접두로 해당 메뉴 원글·MH 테이블만 조회.
 * menuKey 없는 전 테이블 스캔 금지.
 */
import { canonicalizeMenuId } from './menuCanonical.mjs';

const ROOM_PREFIX_RE = /^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_/;

const PREFIX_TO_MENU_ID = {
  guin: 'guin',
  gujik: 'gujik',
  daily: 'daily',
  alba: 'alba',
  errand: 'errand',
  auction: 'auction',
  storeTransfer: 'store',
  lease: 'store',
};

/**
 * @param {string} roomKey
 * @returns {{ origin: string, match: string } | null}
 */
export function tradeChatRoomMenuKeys(roomKey) {
  const m = String(roomKey || '').match(ROOM_PREFIX_RE);
  if (!m) return null;
  const prefix = m[1];
  const rawId = PREFIX_TO_MENU_ID[prefix] || prefix;
  const origin = canonicalizeMenuId(rawId) || rawId;
  const originId = String(origin).replace(/_match$/, '');
  if (!originId) return null;
  return { origin: originId, match: `${originId}_match` };
}

/**
 * @param {(id: string, opts?: { menuKey?: string }) => Promise<Record<string, unknown>|null>} readJobByIdFromPostgres
 * @param {string} listingId
 * @param {string} roomKey
 */
export async function readTradeChatListingById(readJobByIdFromPostgres, listingId, roomKey) {
  const lid = String(listingId || '').trim();
  if (!lid) return null;
  const keys = tradeChatRoomMenuKeys(roomKey);
  if (!keys) return null;
  return (
    (await readJobByIdFromPostgres(lid, { menuKey: keys.origin })) ||
    (await readJobByIdFromPostgres(lid, { menuKey: keys.match }))
  );
}
