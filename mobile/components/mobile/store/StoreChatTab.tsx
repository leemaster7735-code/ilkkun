/** 부동산 채팅 탭 — 매칭 1:1만. 운영관리자 상담은 전역 TradeChatView. */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { resolveEffectiveLoginId } from '../../../services/storeTransfer/storeTransferPlatform';
import { storeTransferRepo } from '../../../services/storeTransfer/storeTransferRepoAccess';
import {
  collectOwnedTradeListingIds,
  filterStoreTransferMatchOnlyTradeRooms,
  getUnreadCountForRoom,
  listStoreTransferTradeRoomsForUser,
  resolveMySenderIdForRoom,
  type TradeRoomMeta,
} from '../../../services/storeTransfer/storeTransferChatStore';
import { buildStoreTransferChatOpenPayloadFromTradeRoom } from '../../../services/storeTransfer/storeTransferChatPayload';
import type { StoreTransferChatOpenPayload } from '../../../services/storeTransfer/storeTransferChatTypes';
import type { UserRole } from '../../../types';
import { usePendingMemberChatFromPush } from '../../../hooks/usePendingMemberChatFromPush';
import { useMenuChatTabIdleScope } from '../../../hooks/useMenuChatTabIdleScope';
import { useMenuChatTabRoomList } from '../../../hooks/useMenuChatTabRoomList';
import KakaoChatRoomList from '../common/KakaoChatRoomList';

const StoreChatShell = lazy(() => import('./StoreChatShell'));

export type StoreChatTabProps = {
  userName?: string;
  userRole?: UserRole | null;
  authUserId?: string;
  active?: boolean;
  onConversationOpenChange?: (open: boolean) => void;
};

const StoreChatTab: React.FC<StoreChatTabProps> = ({
  userName,
  userRole,
  authUserId,
  active = true,
  onConversationOpenChange,
}) => {
  const [selected, setSelected] = useState<StoreTransferChatOpenPayload | null>(null);
  const uid = String(authUserId || '').trim();
  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);
  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);

  const onIdleReset = useCallback(() => {
    setSelected(null);
  }, []);

  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({
    pageTitle: '부동산',
    authUserId,
    userName,
    active,
    onIdleReset,
  });

  const fetchOwnedListingIds = useCallback(async () => {
    const data = await storeTransferRepo.getStoreTransferList();
    return collectOwnedTradeListingIds(userName || '', data as Record<string, unknown>[]);
  }, [userName]);

  const { rooms, ownedIds, refreshRooms } = useMenuChatTabRoomList({
    active,
    hasActiveProgress,
    menuScope,
    viewer,
    uid,
    fetchOwnedListingIds,
    listRoomsForUser: listStoreTransferTradeRoomsForUser,
    filterMatchRooms: filterStoreTransferMatchOnlyTradeRooms,
  });

  const buildPayloadFromMeta = useCallback(
    (meta: TradeRoomMeta) =>
      buildStoreTransferChatOpenPayloadFromTradeRoom({
        meta,
        userName: userName || '',
        authUserId,
        userRole: userRole ? String(userRole) : undefined,
      }),
    [userName, authUserId, userRole],
  );

  usePendingMemberChatFromPush<StoreTransferChatOpenPayload>({
    pageTitle: '부동산',
    active: active && hasActiveProgress,
    buildPayload: buildPayloadFromMeta,
    onOpen: setSelected,
  });

  const listRows = useMemo(
    () =>
      [...rooms]
        .sort(
          (a, b) =>
            Date.parse(String(b.lastMessageAt || b.updatedAt || '')) -
            Date.parse(String(a.lastMessageAt || a.updatedAt || '')),
        )
        .map((meta) => ({
          meta,
          unread: getUnreadCountForRoom(meta.roomKey, uid, resolveMySenderIdForRoom(meta, uid, ownedIds)),
        })),
    [rooms, uid, ownedIds],
  );

  useEffect(() => {
    if (!active) {
      onConversationOpenChange?.(false);
      return;
    }
    onConversationOpenChange?.(!!selected);
    return () => onConversationOpenChange?.(false);
  }, [active, selected, onConversationOpenChange]);

  if (!active || !hasActiveProgress) return null;

  if (selected) {
    return (
      <Suspense fallback={null}>
        <StoreChatShell
          payload={selected}
          onBack={() => {
            setSelected(null);
            refreshRooms();
          }}
          backLabel="채팅"
          variant="embedded"
          usePortal={false}
          onMessageSent={refreshRooms}
        />
      </Suspense>
    );
  }

  return (
    <KakaoChatRoomList
      rooms={listRows}
      viewerUserId={uid}
      viewerLoginId={viewerLoginId}
      emptyLabel="부동산 매칭 채팅방이 없습니다"
      onRoomClick={(meta) => {
        const p = buildStoreTransferChatOpenPayloadFromTradeRoom({
          meta,
          userName: userName || '',
          authUserId,
          userRole: userRole ? String(userRole) : undefined,
        });
        if (p) setSelected(p);
      }}
    />
  );
};

export default StoreChatTab;
