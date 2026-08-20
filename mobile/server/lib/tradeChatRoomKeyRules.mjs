/**
 * trade-chat 저장소 — 회원↔회원 1:1(t2_*) 만 허용.
 * 운영자 상담은 messages_v2_rooms (/api/v2/messages) 전용.
 */

/** @type {RegExp} */
export const MEMBER_TRADE_CHAT_ROOM_KEY_RE =
  /^(?:(?:guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_)?t2_.+_b_.+$/;

/** @type {RegExp} */
export const LEGACY_CONSULT_TRADE_ROOM_KEY_RE =
  /^(?:pc-admin-member(?:-adinq)?__|mobile-site-inbox__|t2_admin-support_b_).+/;

export function isMemberTradeChatRoomKey(roomKey) {
  const rk = String(roomKey || '').trim();
  if (!rk || isLegacyConsultTradeRoomKey(rk)) return false;
  return MEMBER_TRADE_CHAT_ROOM_KEY_RE.test(rk);
}

export function isLegacyConsultTradeRoomKey(roomKey) {
  const rk = String(roomKey || '').trim();
  return !!rk && LEGACY_CONSULT_TRADE_ROOM_KEY_RE.test(rk);
}

export function rejectLegacyConsultTradeRoomKey(roomKey, res) {
  if (!isLegacyConsultTradeRoomKey(roomKey)) return false;
  res.status(410).json({
    message:
      '운영자 상담·비회원 문의는 trade-chat 저장소가 아닌 messages_v2 API를 사용합니다. (/api/v2/messages)',
    storage: 'messages_v2_rooms',
  });
  return true;
}

export function rejectNonMemberTradeRoomKey(roomKey, res) {
  if (isMemberTradeChatRoomKey(roomKey)) return false;
  if (rejectLegacyConsultTradeRoomKey(roomKey, res)) return true;
  res.status(400).json({ message: '회원 1:1 매칭·거래 채팅방 roomKey 가 아닙니다.' });
  return true;
}
