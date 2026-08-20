/**
 * 구인 매칭 1:1 채팅 — DB(trade_chat_rooms) 가 원본, 모바일은 표시만.
 */
import {
  readTradeChatRoomBucketFromPostgres,
  upsertTradeChatRoomBucket,
} from '../tradeChatDbOps.mjs';
import { broadcastTradeChatUpdate } from '../jobsEventsSse.mjs';

export function guinMatchTradeRoomKey(originId, requesterUserId) {
  const listingId = String(originId || '').trim();
  const buyer = String(requesterUserId || '').trim();
  if (!listingId || !buyer) return '';
  return `guin_t2_${listingId}_b_${buyer}`;
}

function nowIso() {
  return new Date().toISOString();
}

/**
 * 매칭 확정 직후 등록자↔신청자 방을 연다.
 */
export async function ensureGuinMatchTradeChatRoom({
  originId,
  requesterUserId,
  requesterName,
  origin,
}) {
  const roomKey = guinMatchTradeRoomKey(originId, requesterUserId);
  if (!roomKey) return null;
  let prev = null;
  try {
    prev = await readTradeChatRoomBucketFromPostgres(roomKey);
  } catch {
    prev = null;
  }
  const originObj = origin && typeof origin === 'object' ? origin : {};
  const posterName = String(
    originObj.storeName || originObj.businessName || originObj.name || '구인',
  ).trim();
  const meta = {
    ...(prev?.meta && typeof prev.meta === 'object' ? prev.meta : {}),
    roomKey,
    listingId: String(originId),
    buyerUserId: String(requesterUserId),
    sellerSideId: String(originObj.userId || originObj.authorUserId || `owner:${originId}`),
    categoryLabel: '구인 매칭',
    topicTitle: `구인 · ${posterName}`,
    sellerDisplayName: posterName,
    buyerDisplayName: String(requesterName || '').trim() || '신청자',
    closedAt: null,
    closeReason: null,
    updatedAt: nowIso(),
  };
  const bucket = {
    meta,
    messages: Array.isArray(prev?.messages) ? prev.messages : [],
    likes: prev?.likes && typeof prev.likes === 'object' ? prev.likes : {},
  };
  await upsertTradeChatRoomBucket(roomKey, bucket);
  broadcastTradeChatUpdate(roomKey, { reason: 'guin.match-confirm' });
  return roomKey;
}

/**
 * 매칭 취소 시점부터 채팅 전송을 막는다.
 */
export async function closeGuinMatchTradeChatRoom({ originId, requesterUserId, reason }) {
  const roomKey = guinMatchTradeRoomKey(originId, requesterUserId);
  if (!roomKey) return null;
  let prev = null;
  try {
    prev = await readTradeChatRoomBucketFromPostgres(roomKey);
  } catch {
    prev = null;
  }
  if (!prev || typeof prev !== 'object') return roomKey;
  const ts = nowIso();
  const next = {
    ...prev,
    meta: {
      ...(prev.meta && typeof prev.meta === 'object' ? prev.meta : {}),
      roomKey,
      closedAt: ts,
      closeReason: String(reason || 'match_cancelled'),
      updatedAt: ts,
    },
  };
  await upsertTradeChatRoomBucket(roomKey, next);
  broadcastTradeChatUpdate(roomKey, { reason: 'guin.match-cancel', closed: true });
  return roomKey;
}
