/**
 * 메뉴별 「채팅」 탭 미읽음 합계 훅.
 * - 진행·매칭 중인 방만 집계 — 유휴 메뉴는 0·이벤트 미구독.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import { filterMatchOnlyTradeRooms } from '../services/menuIsolation/filterMatchOnlyTradeRooms';
import {
  filterActiveProgressTradeRooms,
  menuScopeFromPageTitle,
  type MemberTradeChatMenuScope,
} from '../services/menuIsolation/menuActiveProgressTradeChat';
import {
  sumUnreadTradeForMetas,
  type TradeRoomMeta,
} from '../services/chat/tradeChatStore';
import { useMenuChatRuntimeGate } from './useMenuChatRuntimeGate';

type ListRoomsFn = (userId: string, ownedListingIds: string[]) => TradeRoomMeta[];

export function useMenuChatUnread(
  listTradeRoomsForUser: ListRoomsFn,
  authUserId?: string,
  pageTitle?: string,
  userName?: string,
  /** PageMain 에서 useMenuChatPageEnabled 와 공유 — 중복 runtime 구독 방지 */
  runtimeOnOverride?: boolean,
): number {
  const [unread, setUnread] = useState(0);
  const uid = String(authUserId || '').trim();
  const menuScope = useMemo(
    (): MemberTradeChatMenuScope | undefined =>
      pageTitle ? menuScopeFromPageTitle(pageTitle) : undefined,
    [pageTitle],
  );
  const useInternalGate = runtimeOnOverride === undefined;
  const chatRuntimeOn = useMenuChatRuntimeGate({
    menuScope: menuScope ?? 'shared',
    authUserId,
    userName,
    active: useInternalGate && !!menuScope && menuScope !== 'shared',
  });
  const effectiveOn =
    runtimeOnOverride !== undefined
      ? runtimeOnOverride
      : menuScope && menuScope !== 'shared'
        ? chatRuntimeOn
        : true;

  const recompute = useCallback(() => {
    if (!uid || !effectiveOn || !menuScope || menuScope === 'shared') {
      setUnread(0);
      return;
    }
    try {
      const viewer = { authUserId: uid, userName };
      const rooms = filterActiveProgressTradeRooms(
        filterMatchOnlyTradeRooms(listTradeRoomsForUser(uid, [])),
        viewer,
        menuScope,
      );
      setUnread(sumUnreadTradeForMetas(rooms, uid, []));
    } catch {
      /* ignore */
    }
  }, [uid, userName, menuScope, listTradeRoomsForUser, effectiveOn]);

  useEffect(() => {
    recompute();
    if (!effectiveOn) return;
    const unsubChat = subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, recompute);
    const unsubUnread = subscribeToEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH, recompute);
    const onStorage = () => recompute();
    window.addEventListener('storage', onStorage);
    return () => {
      unsubChat();
      unsubUnread();
      window.removeEventListener('storage', onStorage);
    };
  }, [recompute, effectiveOn]);

  return unread;
}
