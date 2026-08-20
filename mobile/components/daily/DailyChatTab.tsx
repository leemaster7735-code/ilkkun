/** 일당 채팅 탭 — 매칭 1:1만. 운영관리자 상담은 전역 TradeChatView. */

import {

  resolveEffectiveLoginId,

} from './../../services/daily/dailyPlatform';

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';

import { dailyApi } from '../../services/daily/dailyApi';

import { filterMatchOnlyTradeRooms } from '../../services/menuIsolation/filterMatchOnlyTradeRooms';

import { listDailyTradeRoomsForUser, type TradeRoomMeta } from '../../services/daily/dailyChatStore';

import { buildDailyChatOpenPayloadFromTradeRoom } from '../../services/daily/dailyChatPayload';

import type { DailyChatOpenPayload } from '../../services/daily/dailyChatTypes';

import type { UserRole } from '../../types';

import { getUnreadCountForRoom, resolveMySenderIdForRoom } from '../../services/daily/dailyChatStore';

import { usePendingMemberChatFromPush } from '../../hooks/usePendingMemberChatFromPush';

import { useMenuChatTabIdleScope } from '../../hooks/useMenuChatTabIdleScope';

import { useMenuChatTabRoomList } from '../../hooks/useMenuChatTabRoomList';

import KakaoChatRoomList from '../mobile/common/KakaoChatRoomList';



const DailyChatShell = lazy(() => import('./DailyChatShell'));



export type DailyChatTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  onConversationOpenChange?: (open: boolean) => void;

};



const DailyChatTab: React.FC<DailyChatTabProps> = ({

  userName, userRole, authUserId, active = true, onConversationOpenChange,

}) => {

  const [selected, setSelected] = useState<DailyChatOpenPayload | null>(null);

  const uid = String(authUserId || '').trim();

  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);

  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);



  const onIdleReset = useCallback(() => {

    setSelected(null);

  }, []);



  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({

    pageTitle: '일당',

    authUserId,

    userName,

    active,

    onIdleReset,

  });



  const fetchOwnedListingIds = useCallback(async () => {

    const postings = await dailyApi.fetchDailyPostings();

    return (postings as Array<Record<string, unknown>>)

      .filter(

        (p) =>

          String(

            (p as { authorUserId?: string; userId?: string }).authorUserId ||

              (p as { userId?: string }).userId ||

              '',

          ) === uid,

      )

      .map((p) => String((p as { id?: string }).id || ''))

      .filter(Boolean);

  }, [uid]);



  const { rooms, ownedIds, refreshRooms } = useMenuChatTabRoomList({

    active,

    hasActiveProgress,

    menuScope,

    viewer,

    uid,

    fetchOwnedListingIds,

    listRoomsForUser: listDailyTradeRoomsForUser,

    filterMatchRooms: filterMatchOnlyTradeRooms,

  });



  const buildPayloadFromMeta = useCallback(

    (meta: TradeRoomMeta) =>

      buildDailyChatOpenPayloadFromTradeRoom({

        meta,

        userName: userName || '',

        authUserId,

        userRole: userRole ? String(userRole) : undefined,

      }),

    [userName, authUserId, userRole],

  );



  usePendingMemberChatFromPush<DailyChatOpenPayload>({

    pageTitle: '일당',

    active: active && hasActiveProgress,

    buildPayload: buildPayloadFromMeta,

    onOpen: setSelected,

  });



  const listRows = useMemo(

    () => [...rooms].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((meta) => ({

      meta,

      categoryLabel: '일당매칭',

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

        <DailyChatShell payload={selected} onBack={() => { setSelected(null); refreshRooms(); }}

          backLabel="채팅" variant="embedded" usePortal={false} onMessageSent={refreshRooms} />

      </Suspense>

    );

  }

  return (

    <KakaoChatRoomList rooms={listRows} viewerUserId={uid} viewerLoginId={viewerLoginId}

      emptyLabel="일당 매칭 채팅방이 없습니다"

      onRoomClick={(meta) => {

        const p = buildDailyChatOpenPayloadFromTradeRoom({ meta, userName: userName || '', authUserId, userRole: userRole ? String(userRole) : undefined });

        if (p) setSelected(p);

      }} />

  );

};



export default DailyChatTab;


