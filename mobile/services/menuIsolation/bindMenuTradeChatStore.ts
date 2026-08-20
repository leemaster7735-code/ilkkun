/**
 * 메뉴 전용 Trade 채팅 API — roomKey·목록·미읽음이 해당 menuId 스코프만 다룸.
 * 구현 코어는 tradeChatStore 이지만, 메뉴 모듈 밖에서는 *ChatStore 만 import.
 * 운영 상담(pc-admin-member)은 목록에 넣지 않는다 — TradeChatView 전용.
 */
import * as core from '../chat/tradeChatStore';
import type { TradeRoomMeta, TradeChatMessage } from '../chat/tradeChatStore';
import { TRADE_CHAT_BC } from '../chat/tradeChatBcConstants';

export type { TradeRoomMeta, TradeChatMessage };
export type MenuTradeChatStoreApi = ReturnType<typeof bindMenuTradeChatStore>;

const OTHER_MENU_ROOM_PREFIX =
  /^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_/;

const MENU_PAGE_ALIASES: Record<string, readonly string[]> = {
  guin: ['구인'],
  gujik: ['구직'],
  daily: ['일당'],
  alba: ['아르바이트'],
  errand: ['심부름'],
  auction: ['상품판매', '상품경매', '폐업제품'],
  storeTransfer: ['부동산', '매장 양도양수'],
};

function roomBelongsToMenu(roomKey: string, menuId: string): boolean {
  const rk = String(roomKey || '');
  return rk.startsWith(`${menuId}_`);
}

function pageAliases(menuId: string, pageLabel: string): readonly string[] {
  const extra = MENU_PAGE_ALIASES[menuId];
  if (extra?.length) return extra;
  return [pageLabel];
}

function metaBelongsToMenu(
  meta: TradeRoomMeta | null | undefined,
  menuId: string,
  pageLabel: string,
): boolean {
  if (!meta) return false;
  if (core.isAdminSupportTradeRoomMeta(meta)) return false;
  const rk = String(meta.roomKey || '');
  if (roomBelongsToMenu(rk, menuId)) return true;
  if (OTHER_MENU_ROOM_PREFIX.test(rk)) return false;
  const aliases = pageAliases(menuId, pageLabel);
  const raw = String(meta.categoryLabel || '').trim();
  const stripped = raw.replace(/\s*매칭\s*$/, '').trim();
  return aliases.includes(raw) || aliases.includes(stripped);
}

export function bindMenuTradeChatStore(menuId: string, pageLabel: string) {
  const tradeRoomKey = (listingId: string | number, buyerUserId: string) =>
    core.tradeRoomKey(listingId, buyerUserId, menuId);

  const ensureJobMatchTradeRoom = (
    params: Parameters<typeof core.ensureJobMatchTradeRoom>[0],
  ) => core.ensureJobMatchTradeRoom({ ...params, menuScope: menuId });

  const listTradeRoomsForUser = (userId: string, ownedListingIds: string[]) =>
    core
      .listTradeRoomsForUser(userId, ownedListingIds, { scopes: [menuId, 'shared'] })
      .filter((m) => !core.isAdminSupportTradeRoomMeta(m) && metaBelongsToMenu(m, menuId, pageLabel));

  const sumUnreadTradeForMetas = (
    metas: TradeRoomMeta[],
    userId: string,
    ownedListingIds: string[],
  ) =>
    core.sumUnreadTradeForMetas(
      metas.filter((m) => metaBelongsToMenu(m, menuId, pageLabel)),
      userId,
      ownedListingIds,
    );

  const isMenuMatchTradeRoom = (meta: TradeRoomMeta | null | undefined) =>
    !!meta && metaBelongsToMenu(meta, menuId, pageLabel);

  return {
    menuId,
    pageLabel,
    TRADE_CHAT_BC: `${TRADE_CHAT_BC}_${menuId}`,
    tradeRoomKey,
    ensureJobMatchTradeRoom,
    listTradeRoomsForUser,
    sumUnreadTradeForMetas,
    isMenuMatchTradeRoom,
    isJobMatchTradeRoomMeta: core.isJobMatchTradeRoomMeta,
    abandonEmptyJobMatchTradeRoom: core.abandonEmptyJobMatchTradeRoom,
    leaveJobMatchTradeRoomForUser: core.leaveJobMatchTradeRoomForUser,
    deleteTradeRoomCompletely: core.deleteTradeRoomCompletely,
    abandonEmptyTradeRoom: core.abandonEmptyTradeRoom,
    loadTradeRoomMeta: core.loadTradeRoomMeta,
    saveTradeRoomMeta: core.saveTradeRoomMeta,
    loadTradeMessages: core.loadTradeMessages,
    loadTradeMessagesForUser: core.loadTradeMessagesForUser,
    clearTradeRoomForUser: core.clearTradeRoomForUser,
    markTradeRoomRead: core.markTradeRoomRead,
    getTradeRoomLastReadMessageId: core.getTradeRoomLastReadMessageId,
    resolveJobMatchOutboundFromMeta: core.resolveJobMatchOutboundFromMeta,
    resolveMySenderIdForRoom: core.resolveMySenderIdForRoom,
    getUnreadCountForRoom: core.getUnreadCountForRoom,
    collectOwnedTradeListingIds: core.collectOwnedTradeListingIds,
    collectOwnedJobMatchListingIds: core.collectOwnedJobMatchListingIds,
    inferJobMatchListPageTitle: core.inferJobMatchListPageTitle,
    mergeTradeRoomFromRemote: core.mergeTradeRoomFromRemote,
    pullTradeChatRoomFromServer: core.pullTradeChatRoomFromServer,
    replaceTradeMessages: core.replaceTradeMessages,
    appendTradeMessage: core.appendTradeMessage,
    closeJobMatchTradeRoom: core.closeJobMatchTradeRoom,
    isTradeRoomChatClosed: core.isTradeRoomChatClosed,
    subscribeTradeRoom: core.subscribeTradeRoom,
    userHasLeftTradeRoom: core.userHasLeftTradeRoom,
    markUserLeftTradeRoom: core.markUserLeftTradeRoom,
    unmarkUserLeftTradeRoom: core.unmarkUserLeftTradeRoom,
    ensureTradeRoom: core.ensureTradeRoom,
    getSellerSideId: core.getSellerSideId,
  };
}
