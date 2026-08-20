/**
 * 심부름 채팅 탭 — MenuPageChatTab 미사용.
 *
 * 매칭 1:1 방만 표시합니다. 운영관리자 상담은 전역 채팅(TradeChatView)으로만 엽니다.
 */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { resolveEffectiveLoginId } from '../../../services/errand/errandPlatform';
import { fetchErrandOwnedListingIds } from '../../../services/errand/errandApi';
import {
  filterErrandMatchOnlyTradeRooms,
  listErrandTradeRoomsForUser,
  getUnreadCountForRoom,
  resolveMySenderIdForRoom,
  type TradeRoomMeta,
} from '../../../services/errand/errandChatStore';
import { buildErrandChatOpenPayloadFromTradeRoom } from '../../../services/errand/errandChatPayload';
import type { ErrandChatOpenPayload } from '../../../services/errand/errandChatTypes';
import type { UserRole } from '../../../types';
import { usePendingMemberChatFromPush } from '../../../hooks/usePendingMemberChatFromPush';
import { useMenuChatTabIdleScope } from '../../../hooks/useMenuChatTabIdleScope';
import { useMenuChatTabRoomList } from '../../../hooks/useMenuChatTabRoomList';
import KakaoChatRoomList from '../common/KakaoChatRoomList';

const ErrandChatShell = lazy(() => import('./ErrandChatShell'));

export type ErrandChatTabProps = {
  userName?: string;
  userRole?: UserRole | null;
  authUserId?: string;
  active?: boolean;
  onConversationOpenChange?: (open: boolean) => void;
};

const ErrandChatTab: React.FC<ErrandChatTabProps> = ({
  userName,
  userRole,
  authUserId,
  active = true,
  onConversationOpenChange,
}) => {
  const [selected, setSelected] = useState<ErrandChatOpenPayload | null>(null);

  const uid = String(authUserId || '').trim();
  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);
  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);

  const onIdleReset = useCallback(() => {
    setSelected(null);
  }, []);

  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({
    pageTitle: '심부름',
    authUserId,
    userName,
    active,
    onIdleReset,
  });

  const fetchOwnedListingIds = useCallback(async () => fetchErrandOwnedListingIds(uid), [uid]);

  const { rooms, ownedIds, refreshRooms } = useMenuChatTabRoomList({
    active,
    hasActiveProgress,
    menuScope,
    viewer,
    uid,
    fetchOwnedListingIds,
    listRoomsForUser: listErrandTradeRoomsForUser,
    filterMatchRooms: filterErrandMatchOnlyTradeRooms,
  });

  const buildPayloadFromMeta = useCallback(
    (meta: TradeRoomMeta) =>
      buildErrandChatOpenPayloadFromTradeRoom({
        meta,
        userName: userName || '',
        authUserId,
        userRole: userRole ? String(userRole) : undefined,
      }),
    [userName, authUserId, userRole],
  );

  usePendingMemberChatFromPush<ErrandChatOpenPayload>({
    pageTitle: '심부름',
    active: active && hasActiveProgress,
    buildPayload: buildPayloadFromMeta,
    onOpen: (p) => {
      if (p) setSelected(p);
    },
  });

  const listRows = useMemo(
    () =>
      [...rooms]
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((meta) => ({
          meta,
          categoryLabel: '심부름매칭',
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
        <ErrandChatShell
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
      emptyLabel="심부름 매칭 채팅방이 없습니다"
      onRoomClick={(meta) => {
        const p = buildErrandChatOpenPayloadFromTradeRoom({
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

export default ErrandChatTab;
