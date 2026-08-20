import type { MessagesV2RoomSummary } from './messagesV2Api';

/**
 * 광고문의 전용 채팅방 판별 규칙.
 * 서버 식별자(ownerId prefix)를 우선하고, 레거시 데이터(tradeName)도 보조로 허용한다.
 */
export function isAdInquiryMessagesRoom(room: MessagesV2RoomSummary): boolean {
  const ownerId = String(room.ownerId || '').toLowerCase();
  const tradeName = String(room.ownerTradeName || '').toLowerCase();
  return ownerId.startsWith('adinq_') || tradeName.includes('광고문의') || tradeName.includes('ad inquiry');
}
