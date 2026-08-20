/**
 * 메뉴 ChatTab 방 목록 — owned ID는 mount 1회, TRADE_CHAT_UPDATE 는 로컬만 갱신(HTTP 금지).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import type { TradeRoomMeta } from '../services/chat/tradeChatStore';
import {
  filterActiveProgressTradeRooms,
  type MemberTradeChatMenuScope,
  type MemberTradeChatPollViewer,
} from '../services/menuIsolation/menuActiveProgressTradeChat';

export function useMenuChatTabRoomList(opts: {
  active: boolean;
  hasActiveProgress: boolean;
  menuScope: MemberTradeChatMenuScope;
  viewer: MemberTradeChatPollViewer;
  uid: string;
  fetchOwnedListingIds: () => Promise<string[]>;
  listRoomsForUser: (uid: string, ownedIds: string[]) => TradeRoomMeta[];
  filterMatchRooms?: (rooms: TradeRoomMeta[]) => TradeRoomMeta[];
}): {
  rooms: TradeRoomMeta[];
  ownedIds: string[];
  refreshRooms: () => void;
  reloadOwnedAndRooms: () => Promise<void>;
} {
  const {
    active,
    hasActiveProgress,
    menuScope,
    viewer,
    uid,
    fetchOwnedListingIds,
    listRoomsForUser,
    filterMatchRooms = (rooms) => rooms,
  } = opts;

  const [rooms, setRooms] = useState<TradeRoomMeta[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const ownedRef = useRef<string[]>([]);

  const refreshRooms = useCallback(() => {
    if (!uid || !hasActiveProgress) {
      setRooms([]);
      return;
    }
    const matchRooms = filterMatchRooms(listRoomsForUser(uid, ownedRef.current));
    setRooms(filterActiveProgressTradeRooms(matchRooms, viewer, menuScope));
  }, [uid, hasActiveProgress, viewer, menuScope, listRoomsForUser, filterMatchRooms]);

  const reloadOwnedAndRooms = useCallback(async () => {
    if (!uid || !hasActiveProgress) {
      ownedRef.current = [];
      setOwnedIds([]);
      setRooms([]);
      return;
    }
    let owned: string[] = [];
    try {
      owned = await fetchOwnedListingIds();
    } catch {
      /* ignore */
    }
    ownedRef.current = owned;
    setOwnedIds(owned);
    refreshRooms();
  }, [uid, hasActiveProgress, fetchOwnedListingIds, refreshRooms]);

  useEffect(() => {
    if (!active || !hasActiveProgress) {
      ownedRef.current = [];
      setOwnedIds([]);
      setRooms([]);
      return;
    }
    void reloadOwnedAndRooms();
  }, [active, hasActiveProgress, reloadOwnedAndRooms]);

  useEffect(() => {
    if (!active || !hasActiveProgress) return;
    return subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, refreshRooms);
  }, [active, hasActiveProgress, refreshRooms]);

  return { rooms, ownedIds, refreshRooms, reloadOwnedAndRooms };
}
