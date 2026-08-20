/**

 * 구인 채팅 탭 — 구인 매칭 1:1만 (trade-chat). 운영 상담은 전역 TradeChatView / 메시지 버튼.

 */

import {

  resolveEffectiveLoginId,

} from './../../services/guin/guinPlatform';

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';

import { guinApi } from '../../services/guin/guinApi';

import { filterMatchOnlyTradeRooms } from '../../services/menuIsolation/filterMatchOnlyTradeRooms';

import { listGuinTradeRoomsForUser, type TradeRoomMeta } from '../../services/guin/guinChatStore';

import { buildGuinChatOpenPayloadFromTradeRoom } from '../../services/guin/guinChatPayload';

import type { GuinChatOpenPayload } from '../../services/guin/guinChatTypes';

import type { UserRole } from '../../types';

import { getUnreadCountForRoom, resolveMySenderIdForRoom } from '../../services/guin/guinChatStore';

import { usePendingMemberChatFromPush } from '../../hooks/usePendingMemberChatFromPush';

import { useMenuChatTabIdleScope } from '../../hooks/useMenuChatTabIdleScope';

import { useMenuChatTabRoomList } from '../../hooks/useMenuChatTabRoomList';

import KakaoChatRoomList from '../mobile/common/KakaoChatRoomList';



const GuinChatShell = lazy(() => import('./GuinChatShell'));



export type GuinChatTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  onConversationOpenChange?: (open: boolean) => void;

};



const GuinChatTab: React.FC<GuinChatTabProps> = ({

  userName,

  userRole,

  authUserId,

  active = true,

  onConversationOpenChange,

}) => {

  const [selected, setSelected] = useState<GuinChatOpenPayload | null>(null);



  const uid = String(authUserId || '').trim();

  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(uid), [uid]);

  const viewer = useMemo(() => ({ authUserId: uid, userName }), [uid, userName]);



  const onIdleReset = useCallback(() => {

    setSelected(null);

  }, []);



  const { hasActiveProgress, menuScope } = useMenuChatTabIdleScope({

    pageTitle: '구인',

    authUserId,

    userName,

    active,

    onIdleReset,

  });



  const fetchOwnedListingIds = useCallback(async () => {

    const postings = await guinApi.fetchGuinPostings();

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

    listRoomsForUser: listGuinTradeRoomsForUser,

    filterMatchRooms: filterMatchOnlyTradeRooms,

  });



  const buildPayloadFromMeta = useCallback(

    (meta: TradeRoomMeta) =>

      buildGuinChatOpenPayloadFromTradeRoom({

        meta,

        userName: userName || '',

        authUserId,

        userRole: userRole ? String(userRole) : undefined,

      }),

    [userName, authUserId, userRole],

  );



  usePendingMemberChatFromPush<GuinChatOpenPayload>({

    pageTitle: '구인',

    active: active && hasActiveProgress,

    buildPayload: buildPayloadFromMeta,

    onOpen: setSelected,

  });



  const listRows = useMemo(

    () =>

      [...rooms]

        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))

        .map((meta) => ({

          meta,

          categoryLabel: '구인매칭',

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

        <GuinChatShell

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

      emptyLabel="구인 매칭 채팅방이 없습니다"

      onRoomClick={(meta) => {

        const p = buildGuinChatOpenPayloadFromTradeRoom({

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



export default GuinChatTab;


