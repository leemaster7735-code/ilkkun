/** 구직 채팅 탭 — 매칭 1:1만. 운영관리자 상담은 전역 TradeChatView. */

import {

  resolveEffectiveLoginId,

} from './../../services/gujik/gujikPlatform';

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';

import { gujikApi } from '../../services/gujik/gujikApi';

import { filterMatchOnlyTradeRooms } from '../../services/menuIsolation/filterMatchOnlyTradeRooms';

import { listGujikTradeRoomsForUser, type TradeRoomMeta } from '../../services/gujik/gujikChatStore';

import { buildGujikChatOpenPayloadFromTradeRoom } from '../../services/gujik/gujikChatPayload';

import type { GujikChatOpenPayload } from '../../services/gujik/gujikChatTypes';

import type { UserRole } from '../../types';

import { getUnreadCountForRoom, resolveMySenderIdForRoom } from '../../services/gujik/gujikChatStore';

import { usePendingMemberChatFromPush } from '../../hooks/usePendingMemberChatFromPush';

import { useMenuChatTabIdleScope } from '../../hooks/useMenuChatTabIdleScope';

import { useMenuChatTabRoomList } from '../../hooks/useMenuChatTabRoomList';

import KakaoChatRoomList from '../mobile/common/KakaoChatRoomList';



const GujikChatShell = lazy(() => import('./GujikChatShell'));



export type GujikChatTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  onConversationOpenChange?: (open: boolean) => void;

};



const GujikChatTab: React.FC<GujikChatTabProps> = ({

  userName, userRole, authUserId, active = true, onConversationOpenChange,

}) => {

  const [selected, setSelected] = useState<GujikChatOpenPayload | null>(null);

  const uid = String(authUserId || '').trim();

  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);

  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);



  const onIdleReset = useCallback(() => {

    setSelected(null);

  }, []);



  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({

    pageTitle: '구직',

    authUserId,

    userName,

    active,

    onIdleReset,

  });



  const fetchOwnedListingIds = useCallback(async () => {

    const postings = await gujikApi.fetchGujikPostings();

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

    listRoomsForUser: listGujikTradeRoomsForUser,

    filterMatchRooms: filterMatchOnlyTradeRooms,

  });



  const buildPayloadFromMeta = useCallback(

    (meta: TradeRoomMeta) =>

      buildGujikChatOpenPayloadFromTradeRoom({

        meta,

        userName: userName || '',

        authUserId,

        userRole: userRole ? String(userRole) : undefined,

      }),

    [userName, authUserId, userRole],

  );



  usePendingMemberChatFromPush<GujikChatOpenPayload>({

    pageTitle: '구직',

    active: active && hasActiveProgress,

    buildPayload: buildPayloadFromMeta,

    onOpen: setSelected,

  });



  const listRows = useMemo(

    () => [...rooms].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((meta) => ({

      meta,

      categoryLabel: '구직매칭',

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

        <GujikChatShell payload={selected} onBack={() => { setSelected(null); refreshRooms(); }}

          backLabel="채팅" variant="embedded" usePortal={false} onMessageSent={refreshRooms} />

      </Suspense>

    );

  }

  return (

    <KakaoChatRoomList rooms={listRows} viewerUserId={uid} viewerLoginId={viewerLoginId}

      emptyLabel="구직 매칭 채팅방이 없습니다"

      onRoomClick={(meta) => {

        const p = buildGujikChatOpenPayloadFromTradeRoom({ meta, userName: userName || '', authUserId, userRole: userRole ? String(userRole) : undefined });

        if (p) setSelected(p);

      }} />

  );

};



export default GujikChatTab;


