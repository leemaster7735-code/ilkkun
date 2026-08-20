/**
 * 부동산 전용 매칭 채팅 저장소 API.
 * 운영관리자 상담은 TradeChatView — 매칭 1:1만 `storeTransfer_` 스코프.
 */
import { bindMenuTradeChatStore } from '../menuIsolation/bindMenuTradeChatStore';
import { registerMenuTradeChatProvider } from '../menuIsolation/menuTradeChatRegistry';
import { isAdminSupportTradeRoomMeta } from '../chat/tradeChatStore';

const api = bindMenuTradeChatStore('storeTransfer', '부동산');

export type { TradeRoomMeta, TradeChatMessage } from '../menuIsolation/bindMenuTradeChatStore';

export const tradeRoomKey = api.tradeRoomKey;
export const ensureJobMatchTradeRoom = api.ensureJobMatchTradeRoom;
export const listTradeRoomsForUser = api.listTradeRoomsForUser;
export const sumUnreadTradeForMetas = api.sumUnreadTradeForMetas;
export const isStoreTransferMatchTradeRoom = api.isMenuMatchTradeRoom;
export const listStoreTransferTradeRoomsForUser = api.listTradeRoomsForUser;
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

export const storeTransferTradeChatApi = api;

registerMenuTradeChatProvider({
  menuId: 'storeTransfer',
  listTradeRoomsForUser: api.listTradeRoomsForUser,
});

/** 부동산 채팅 탭 — 매칭 1:1만 (운영 상담 방 제외). */
export function filterStoreTransferMatchOnlyTradeRooms(
  rooms: readonly TradeRoomMeta[],
): TradeRoomMeta[] {
  return rooms.filter(
    (r) => !isAdminSupportTradeRoomMeta(r) && isStoreTransferMatchTradeRoom(r),
  );
}
