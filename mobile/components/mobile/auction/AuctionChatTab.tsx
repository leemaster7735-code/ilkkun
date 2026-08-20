/** 상품판매 채팅 탭 — 매칭 1:1만. 운영관리자 상담은 전역 TradeChatView. */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { resolveEffectiveLoginId } from '../../../services/auction/auctionPlatform';
import { auctionRepo } from '../../../services/auction/auctionRepoAccess';
import {
  collectOwnedTradeListingIds,
  filterAuctionMatchOnlyTradeRooms,
  getUnreadCountForRoom,
  listAuctionTradeRoomsForUser,
  resolveMySenderIdForRoom,
  type TradeRoomMeta,
} from '../../../services/auction/auctionChatStore';
import { buildAuctionChatOpenPayloadFromTradeRoom } from '../../../services/auction/auctionChatPayload';
import type { AuctionChatOpenPayload } from '../../../services/auction/auctionChatTypes';
import type { UserRole } from '../../../types';
import { usePendingMemberChatFromPush } from '../../../hooks/usePendingMemberChatFromPush';
import { useMenuChatTabIdleScope } from '../../../hooks/useMenuChatTabIdleScope';
import { useMenuChatTabRoomList } from '../../../hooks/useMenuChatTabRoomList';
import KakaoChatRoomList from '../common/KakaoChatRoomList';

const AuctionChatShell = lazy(() => import('./AuctionChatShell'));

export type AuctionChatTabProps = {
  userName?: string;
  userRole?: UserRole | null;
  authUserId?: string;
  active?: boolean;
  onConversationOpenChange?: (open: boolean) => void;
};

const AuctionChatTab: React.FC<AuctionChatTabProps> = ({
  userName,
  userRole,
  authUserId,
  active = true,
  onConversationOpenChange,
}) => {
  const [selected, setSelected] = useState<AuctionChatOpenPayload | null>(null);
  const uid = String(authUserId || '').trim();
  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);
  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);

  const onIdleReset = useCallback(() => {
    setSelected(null);
  }, []);

  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({
    pageTitle: '상품판매',
    authUserId,
    userName,
    active,
    onIdleReset,
  });

  const fetchOwnedListingIds = useCallback(async () => {
    const data = await auctionRepo.getAuctionList();
    return collectOwnedTradeListingIds(userName || '', data as Record<string, unknown>[]);
  }, [userName]);

  const { rooms, ownedIds, refreshRooms } = useMenuChatTabRoomList({
    active,
    hasActiveProgress,
    menuScope,
    viewer,
    uid,
    fetchOwnedListingIds,
    listRoomsForUser: listAuctionTradeRoomsForUser,
    filterMatchRooms: filterAuctionMatchOnlyTradeRooms,
  });

  const buildPayloadFromMeta = useCallback(
    (meta: TradeRoomMeta) =>
      buildAuctionChatOpenPayloadFromTradeRoom({
        meta,
        userName: userName || '',
        authUserId,
        userRole: userRole ? String(userRole) : undefined,
      }),
    [userName, authUserId, userRole],
  );

  usePendingMemberChatFromPush<AuctionChatOpenPayload>({
    pageTitle: '상품판매',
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
        <AuctionChatShell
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
      emptyLabel="상품판매 매칭 채팅방이 없습니다"
      onRoomClick={(meta) => {
        const p = buildAuctionChatOpenPayloadFromTradeRoom({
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

export default AuctionChatTab;
