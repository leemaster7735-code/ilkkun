/**
 * 메뉴 페이지 「채팅」 탭 — 매칭 1:1 방만.
 * 운영관리자 상담(홈 「운영채팅」 / messages_v2) 방은 제외 — TradeChatView 전용.
 */
import type { TradeRoomMeta } from '../chat/tradeChatStore';
import {
  isAdminSupportTradeRoomMeta,
  isJobMatchTradeRoomMeta,
} from '../chat/tradeChatStore';

export function filterMatchOnlyTradeRooms(rooms: TradeRoomMeta[]): TradeRoomMeta[] {
  return rooms.filter((r) => !isAdminSupportTradeRoomMeta(r) && isJobMatchTradeRoomMeta(r));
}
