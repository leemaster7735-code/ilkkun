/**
 * 앱 셸·TradeChatView·공용 채팅 UI — 메뉴 비의존 진입점.
 * 메뉴별 방 목록은 레지스트리(자기 등록)에서만 합산한다.
 */
import {
  adminSupportTradeRoomKey,
  ensureAdminSupportTradeRoom,
  isAdminSupportTradeRoomMeta,
  listAdminSupportTradeRoomsForUser as listAdminSupportFromSharedStore,
  sumUnreadTradeForMetas as sumUnreadShared,
  collectOwnedTradeListingIds,
  collectOwnedJobMatchListingIds,
  TRADE_CHAT_BC,
  loadTradeRoomMeta,
  saveTradeRoomMeta,
  loadTradeMessagesForUser,
  markTradeRoomRead,
  getUnreadCountForRoom,
  resolveMySenderIdForRoom,
  resolveJobMatchOutboundFromMeta,
  appendTradeMessage,
  subscribeTradeRoom,
  pullTradeChatRoomFromServer,
  mergeTradeRoomFromRemote,
  replaceTradeMessages,
  deleteTradeRoomCompletely,
  clearTradeRoomForUser,
  abandonEmptyJobMatchTradeRoom,
  abandonEmptyTradeRoom,
  leaveJobMatchTradeRoomForUser,
  ensureTradeRoom,
  ensureJobMatchTradeRoom,
  tradeRoomKey,
  isJobMatchTradeRoomMeta,
  markUserLeftTradeRoom,
  unmarkUserLeftTradeRoom,
  userHasLeftTradeRoom,
  getSellerSideId,
  type TradeRoomMeta,
  type TradeChatMessage,
} from '../chat/tradeChatStore';
import './menuTradeChatBootstrap';
import { listRegisteredMenuTradeRoomsForUser } from './menuTradeChatRegistry';

export type { TradeRoomMeta, TradeChatMessage };

/**
 * 메뉴 매칭 1:1 방만 (레지스트리). 운영 상담은 넣지 않음.
 * `includeAdminSupport: true` 는 운영 상담만 반환(혼합 목록 없음) — TradeChatView 는
 * `listAdminSupportTradeRoomsForUser` 를 쓴다.
 */
export function listTradeRoomsForUser(
  userId: string,
  ownedListingIds: string[],
  opts?: { includeAdminSupport?: boolean },
): TradeRoomMeta[] {
  if (opts?.includeAdminSupport === true) {
    return listAdminSupportFromSharedStore(userId);
  }
  return listRegisteredMenuTradeRoomsForUser(userId, ownedListingIds);
}

/** 운영관리자 1:1 상담 방만 — shared 스코프. 메뉴 매칭 레지스트리를 순회하지 않음 */
export function listAdminSupportTradeRoomsForUser(userId: string): TradeRoomMeta[] {
  return listAdminSupportFromSharedStore(userId);
}

export function sumUnreadAdminSupportTrade(userId: string): number {
  return sumUnreadTradeForMetas(listAdminSupportTradeRoomsForUser(userId), userId, []);
}

export function sumUnreadTradeForMetas(
  metas: TradeRoomMeta[],
  userId: string,
  ownedListingIds: string[],
): number {
  return sumUnreadShared(metas, userId, ownedListingIds);
}

export function sumUnreadAllMenuTrade(userId: string, ownedListingIds: string[]): number {
  return sumUnreadTradeForMetas(
    listRegisteredMenuTradeRoomsForUser(userId, ownedListingIds),
    userId,
    ownedListingIds,
  );
}

export {
  adminSupportTradeRoomKey,
  ensureAdminSupportTradeRoom,
  isAdminSupportTradeRoomMeta,
  collectOwnedTradeListingIds,
  collectOwnedJobMatchListingIds,
  TRADE_CHAT_BC,
  loadTradeRoomMeta,
  saveTradeRoomMeta,
  loadTradeMessagesForUser,
  markTradeRoomRead,
  getUnreadCountForRoom,
  resolveMySenderIdForRoom,
  resolveJobMatchOutboundFromMeta,
  appendTradeMessage,
  subscribeTradeRoom,
  pullTradeChatRoomFromServer,
  mergeTradeRoomFromRemote,
  replaceTradeMessages,
  deleteTradeRoomCompletely,
  clearTradeRoomForUser,
  abandonEmptyJobMatchTradeRoom,
  abandonEmptyTradeRoom,
  leaveJobMatchTradeRoomForUser,
  ensureTradeRoom,
  ensureJobMatchTradeRoom,
  tradeRoomKey,
  isJobMatchTradeRoomMeta,
  markUserLeftTradeRoom,
  unmarkUserLeftTradeRoom,
  userHasLeftTradeRoom,
  getSellerSideId,
};
