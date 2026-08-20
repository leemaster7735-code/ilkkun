/**
 * 심부름 전용 매칭 채팅 저장소 API.
 *
 * 채팅은 두 갈래로 완전 분리합니다.
 * 1) 운영관리자 상담 — 전역 TradeChatView + ensureAdminSupportTradeRoom (이 모듈 미사용)
 * 2) 매칭 1:1 — 등록자↔신청자 jobMatch 방만 (roomKey `errand_` 스코프)
 */
import { bindMenuTradeChatStore } from '../menuIsolation/bindMenuTradeChatStore';
import { registerMenuTradeChatProvider } from '../menuIsolation/menuTradeChatRegistry';
import { isAdminSupportTradeRoomMeta } from '../chat/tradeChatStore';

const api = bindMenuTradeChatStore('errand', '심부름');

export type { TradeRoomMeta, TradeChatMessage } from '../menuIsolation/bindMenuTradeChatStore';

export const tradeRoomKey = api.tradeRoomKey;
export const ensureJobMatchTradeRoom = api.ensureJobMatchTradeRoom;
export const listTradeRoomsForUser = api.listTradeRoomsForUser;
export const sumUnreadTradeForMetas = api.sumUnreadTradeForMetas;
export const isErrandMatchTradeRoom = api.isMenuMatchTradeRoom;
export const listErrandTradeRoomsForUser = api.listTradeRoomsForUser;
export const abandonEmptyJobMatchTradeRoom = api.abandonEmptyJobMatchTradeRoom;
export const loadTradeRoomMeta = api.loadTradeRoomMeta;
export const saveTradeRoomMeta = api.saveTradeRoomMeta;
export const loadTradeMessagesForUser = api.loadTradeMessagesForUser;
export const markTradeRoomRead = api.markTradeRoomRead;
export const resolveJobMatchOutboundFromMeta = api.resolveJobMatchOutboundFromMeta;
export const resolveMySenderIdForRoom = api.resolveMySenderIdForRoom;
export const getUnreadCountForRoom = api.getUnreadCountForRoom;
export const collectOwnedTradeListingIds = api.collectOwnedTradeListingIds;
export const collectOwnedJobMatchListingIds = api.collectOwnedJobMatchListingIds;
export const appendTradeMessage = api.appendTradeMessage;
export const subscribeTradeRoom = api.subscribeTradeRoom;
export const pullTradeChatRoomFromServer = api.pullTradeChatRoomFromServer;
export const isJobMatchTradeRoomMeta = api.isJobMatchTradeRoomMeta;
export const unmarkUserLeftTradeRoom = api.unmarkUserLeftTradeRoom;
export const markUserLeftTradeRoom = api.markUserLeftTradeRoom;
export const deleteTradeRoomCompletely = api.deleteTradeRoomCompletely;
export const clearTradeRoomForUser = api.clearTradeRoomForUser;
export const mergeTradeRoomFromRemote = api.mergeTradeRoomFromRemote;
export const replaceTradeMessages = api.replaceTradeMessages;
export const ensureTradeRoom = api.ensureTradeRoom;
export const getSellerSideId = api.getSellerSideId;
export const inferJobMatchListPageTitle = api.inferJobMatchListPageTitle;

export const errandTradeChatApi = api;

registerMenuTradeChatProvider({
  menuId: 'errand',
  listTradeRoomsForUser: api.listTradeRoomsForUser,
});

/** 심부름 채팅 탭 — 매칭 1:1만 (운영 상담 방 제외). menuIsolation 공용 필터 미사용. */
export function filterErrandMatchOnlyTradeRooms(
  rooms: readonly TradeRoomMeta[],
): TradeRoomMeta[] {
  return rooms.filter(
    (r) =>
      !isAdminSupportTradeRoomMeta(r) &&
      isJobMatchTradeRoomMeta(r) &&
      isErrandMatchTradeRoom(r),
  );
}
