import { useEffect, useCallback, useRef } from 'react';
import { RealtimeClient } from '../services/realtime/RealtimeClient';
import {
  ensureAppForegroundListeners,
  subscribeAppForeground,
} from '../services/realtime/appForegroundState';
import { shouldHoldRealtimeSseConnection } from '../services/realtime/realtimeSseEligibility';
import { subscribeMhWakeSignal } from '../services/runtime/mhWakeBus';
import { subscribeErrandAiRuntime } from '../services/errand/errandAiAutoDispatchRuntime';
import { getJobsEventsStreamUrl, isRealtimePushEnabled } from '../services/api/apiConfig';
import {
  markJobDeletedLocallyForRow,
  unmarkJobDeletedLocally,
} from '../services/menuIsolation/menuDeletedJobsRouter';
import { ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '../services/repositories/errandRepo';
import { detailTouchesErrand, dispatchErrandMhSync } from '../services/errand/errandMatchMhSync';
import type { RecruitMhSyncDetail } from '../services/matchHistory/recruitMatchSyncEvents';
import {
  forceJobsDataRefresh,
  forceJobsDataRefreshForMenuKey,
} from '../services/cache/jobsCacheCoordinator';
import { recruitPageFromOrigin } from '../services/menuIsolation/recruitOriginSyncRouter';
import { forwardGuinMhSyncFromRecruitBroadcast } from '../services/guin/guinMhSyncFromBroadcast';
import { forwardGujikMhSyncFromRecruitBroadcast } from '../services/gujik/gujikMhSyncFromBroadcast';
import { forwardDailyMhSyncFromRecruitBroadcast } from '../services/daily/dailyMhSyncFromBroadcast';
import { forwardAlbaMhSyncFromRecruitBroadcast } from '../services/alba/albaMhSyncFromBroadcast';
import { pullTradeChatRoomFromServer } from '../services/menuIsolation/menuTradeChatShellApi';
import { isMemberTradeChatRoomKey } from '../services/api/tradeChatRemoteSync';
import {
  getActiveMemberTradeChatPollMenuScopes,
  menuScopeFromTradeRoomKey,
} from '../services/menuIsolation/userMemberTradeChatPollEligibility';
import { getActiveViewingTradeRoomKey } from '../services/chat/activeTradeChatRoom';
import { syncMemberAdminConsultFromV2 } from '../services/api/messagesV2MemberSync';
import { resolveEffectiveLoginId } from '../services/auth/sessionProfile';
import { setErrandLiveRoute } from '../services/errand/errandLiveRouteStore';
import { notifyMemberIncomingMessage } from '../services/notification/pushService';
import {
  measureRealtimeHandler,
  scheduleBatchedJobsListRefresh,
  scheduleThrottledRecruitMhSync,
  type JobsListRefreshPayload,
} from '../services/realtime/realtimeEventPerf';

export type { JobsListRefreshPayload };

export type RecruitMhSyncPayload = RecruitMhSyncDetail & { reason?: string };

export type TradeChatUpdatePayload = {
  roomKey?: string;
  messageId?: string;
  reason?: string;
};

export type MessagesV2UpdatePayload = {
  roomId?: string;
  ownerKind?: string;
  ownerId?: string;
  messageId?: string;
  senderKind?: string;
  reason?: string;
};

/**
 * 실시간 push (SSE) — 폴링 대체
 * - `jobs_list_refresh` → 목록 캐시 bust (menuKey 스코프·배치)
 * - `recruit_mh_sync` → 매칭 행 병합 (스로틀)
 * - `trade_chat_update` → 해당 방 메시지 pull
 * - `messages_v2_update` → 운영관리자 상담 방 pull
 */
const MENU_KEY_MAP: Record<string, string> = {
  '구인': 'recruit',
  '구직': 'search',
  '일당': 'daily',
  '아르바이트': 'alba',
  '부동산': 'storeTransfer',
  '매장 양도양수': 'storeTransfer',
  '심부름': 'errand',
};

function applyJobsListRefreshPayload(
  payload: JobsListRefreshPayload | undefined,
  pageTitle?: string,
): void {
  const reason = String(payload?.reason || '');
  const mk = String(payload?.menuKey || '').trim();
  if (mk === 'match') return;

  const jobId = String(payload?.jobId || '').trim();
  const actionRaw = String(payload?.action || 'refresh').trim() as 'refresh' | 'delete' | 'cancel';
  const isMatchCancel = /match[-.]cancel/i.test(reason);
  const isDeleteLike =
    actionRaw === 'delete' ||
    (actionRaw === 'cancel' && !isMatchCancel) ||
    (jobId && /delete|purge/i.test(reason) && !isMatchCancel);
  const originId = String(payload?.originId || '').trim();

  if (isDeleteLike && jobId) {
    const pageHint =
      (mk &&
        ({
          recruit: '구인',
          search: '구직',
          daily: '일당',
          alba: '아르바이트',
          errand: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
          closeout: '상품판매',
          storeTransfer: '부동산',
          lease: '부동산',
        } as Record<string, string>)[mk]) ||
      pageTitle;
    markJobDeletedLocallyForRow(jobId, pageHint);
    if (originId && originId !== jobId) markJobDeletedLocallyForRow(originId, pageHint);
    try {
      window.dispatchEvent(
        new CustomEvent('ilkkun_job_removed', {
          detail: {
            jobId,
            menuKey: mk,
            originId: originId || undefined,
            reason,
            action: actionRaw === 'cancel' ? 'cancel' : 'delete',
          },
        }),
      );
    } catch {
      /* ignore */
    }
    if (mk) {
      forceJobsDataRefreshForMenuKey(mk, reason);
    } else if (pageHint) {
      forceJobsDataRefresh({
        pages: [pageHint],
        bustRecruitLists: true,
        bustMatchHistory: true,
        reason,
      });
    }
    return;
  }

  if (mk) {
    forceJobsDataRefreshForMenuKey(mk, reason);
    return;
  }
  forceJobsDataRefresh({
    reason,
    pages: reason.includes('errand') ? [ERRAND_SUBPAGE_OR_LIST_CONTEXT] : [],
  });
}

function applyRecruitMhSyncPayload(p: RecruitMhSyncPayload): void {
  const cancelled = p.cancelled === true;
  const idsToRemove = Array.isArray(p.matchHistoryIdsToRemove) ? p.matchHistoryIdsToRemove : [];
  const removedIds = cancelled && p.matchHistoryId ? [p.matchHistoryId, ...idsToRemove] : idsToRemove;

  const mhPage = String(
    (p.matchHistory as { matchSourcePage?: string; category?: string } | undefined)
      ?.matchSourcePage ||
      (p.matchHistory as { category?: string } | undefined)?.category ||
      '',
  ).trim();
  const originPage = recruitPageFromOrigin(
    p.origin && typeof p.origin === 'object' ? p.origin : null,
  );
  const deletePageHint =
    originPage ||
    mhPage ||
    (p.origin && typeof p.origin === 'object'
      ? String((p.origin as { category?: string }).category || '').trim()
      : '') ||
    '구인';

  const tradeListingCancel =
    cancelled &&
    (deletePageHint.includes('부동산') ||
      deletePageHint.includes('양도') ||
      deletePageHint.includes('임대') ||
      deletePageHint.includes('점포'));
  const originId = String(
    (p.origin && typeof p.origin === 'object'
      ? (p.origin as { id?: string }).id
      : '') || '',
  ).trim();
  if (tradeListingCancel && originId) {
    unmarkJobDeletedLocally(originId);
  }

  for (const jobId of [...new Set(removedIds)]) {
    if (!jobId) continue;
    if (tradeListingCancel && jobId === originId) continue;
    markJobDeletedLocallyForRow(jobId, deletePageHint);
    try {
      window.dispatchEvent(
        new CustomEvent('ilkkun_job_removed', {
          detail: {
            jobId,
            menuKey: 'match',
            reason: String(p.reason || 'recruit_mh_sync'),
            action: cancelled ? 'cancel' : 'delete',
            ...(tradeListingCancel && originId ? { preserveOriginId: originId } : {}),
          },
        }),
      );
    } catch {
      /* ignore */
    }
  }

  const errandPayload = {
    matchHistoryId: p.matchHistoryId,
    matchHistory: p.matchHistory,
    ownerMatchHistory: (p as { ownerMatchHistory?: Record<string, unknown> }).ownerMatchHistory,
    origin: p.origin,
    cancelled,
    matchHistoryIdsToRemove: idsToRemove.length ? idsToRemove : undefined,
    reason: p.reason,
  };
  forwardGuinMhSyncFromRecruitBroadcast(errandPayload);
  forwardGujikMhSyncFromRecruitBroadcast(errandPayload);
  forwardDailyMhSyncFromRecruitBroadcast(errandPayload);
  forwardAlbaMhSyncFromRecruitBroadcast(errandPayload);
  if (detailTouchesErrand(errandPayload)) {
    dispatchErrandMhSync({
      matchHistoryId: p.matchHistoryId,
      matchHistory: p.matchHistory,
      ownerMatchHistory: (p as { ownerMatchHistory?: Record<string, unknown> }).ownerMatchHistory,
      origin: p.origin,
      cancelled,
      matchHistoryIdsToRemove: idsToRemove.length ? idsToRemove : undefined,
    });
  }
}

export function useMatchRealtime(
  userId: string | undefined,
  pageTitle?: string,
  userName?: string,
) {
  const client = RealtimeClient.instance;
  const pageTitleRef = useRef(pageTitle);
  const userNameRef = useRef(userName);
  const userIdRef = useRef(userId);
  pageTitleRef.current = pageTitle;
  userNameRef.current = userName;
  userIdRef.current = userId;

  const handleJobsRefresh = useCallback((event: { payload: JobsListRefreshPayload }) => {
    if (!String(userIdRef.current || '').trim()) return;
    const payload = event?.payload;
    if (!payload || typeof payload !== 'object') return;
    const mk = String(payload.menuKey || '').trim();
    if (mk === 'match') return;
    scheduleBatchedJobsListRefresh(payload, () => {
      applyJobsListRefreshPayload(payload, pageTitleRef.current);
    });
  }, []);

  const handleRecruitMh = useCallback((event: { payload: RecruitMhSyncPayload }) => {
    if (!String(userIdRef.current || '').trim()) return;
    const p = event?.payload;
    if (!p || typeof p !== 'object') return;
    const sig = [
      String(p.matchHistoryId || ''),
      p.cancelled ? '1' : '0',
      String(p.reason || ''),
    ].join('|');
    scheduleThrottledRecruitMhSync(sig, () => applyRecruitMhSyncPayload(p));
  }, []);

  const handleTradeChat = useCallback(
    (event: { payload: TradeChatUpdatePayload }) => {
      const rk = String(event?.payload?.roomKey || '').trim();
      const uid = String(userId || '').trim();
      if (!rk || !uid || !isMemberTradeChatRoomKey(rk)) return;
      const viewing = getActiveViewingTradeRoomKey();
      if (viewing !== rk) {
        const scope = menuScopeFromTradeRoomKey(rk);
        const activeScopes = getActiveMemberTradeChatPollMenuScopes({ authUserId: uid });
        if (!activeScopes.has(scope)) return;
      }
      const menuPrefix = rk.split('_')[0] || '*';
      measureRealtimeHandler('trade_chat_update', menuPrefix, () => {
        void pullTradeChatRoomFromServer(rk, uid).then((changed) => {
          if (changed) {
            try {
              window.dispatchEvent(
                new CustomEvent('ilkkun_trade_chat_sse', { detail: { roomKey: rk } }),
              );
            } catch {
              /* ignore */
            }
          }
        });
      });
    },
    [userId],
  );

  const handleBannersUpdate = useCallback(() => {
    if (!String(userIdRef.current || '').trim()) return;
    measureRealtimeHandler('banners_update', undefined, () => {
      void (async () => {
        try {
          const [{ syncMobileBannersFromServer }, pageMod] = await Promise.all([
            import('../services/repositories/bannerRepo'),
            import('../services/repositories/pageBannerRepo'),
          ]);
          // 매 이벤트마다 native 이미지 캐시 전체 삭제하지 않음 — sync 가 URL 갱신 담당
          await Promise.allSettled([
            syncMobileBannersFromServer(),
            pageMod.syncPageBannersFromServer(),
          ]);
        } catch {
          /* ignore */
        }
        try {
          window.dispatchEvent(new Event('banner-update'));
          window.dispatchEvent(new Event('page-banner-update'));
        } catch {
          /* ignore */
        }
      })();
    });
  }, []);

  const handleMessagesV2 = useCallback(
    (event: { payload: MessagesV2UpdatePayload }) => {
      const uid = String(userId || '').trim();
      if (!uid) return;
      const ownerId = String(event?.payload?.ownerId || '').trim();
      const myOwnerId = resolveEffectiveLoginId(uid) || uid;
      if (ownerId && ownerId !== myOwnerId && ownerId !== uid) return;
      measureRealtimeHandler('messages_v2_update', 'admin', () => {
        void syncMemberAdminConsultFromV2(uid)
          .then((result) => {
            if (!result.changed && result.status === 'skip') return;
            try {
              window.dispatchEvent(
                new CustomEvent('ilkkun_messages_v2_sse', {
                  detail: { roomKey: result.roomKey, roomId: event?.payload?.roomId },
                }),
              );
            } catch {
              /* ignore */
            }
            if (event?.payload?.senderKind === 'admin') {
              for (const mid of result.newAdminMessageIds) {
                notifyMemberIncomingMessage(mid, {
                  title: '운영관리자',
                  bodyLine: '새로운 메세지가 있습니다',
                  roomKey: result.roomKey,
                });
              }
            }
          })
          .catch(() => {});
      });
    },
    [userId],
  );

  useEffect(() => {
    if (!isRealtimePushEnabled()) return;
    if (!userId) return;

    ensureAppForegroundListeners();
    const login = resolveEffectiveLoginId(userId) || String(userId).trim();
    const streamUrl = getJobsEventsStreamUrl(undefined, login);

    const syncSseConnection = () => {
      if (
        shouldHoldRealtimeSseConnection({
          authUserId: userId,
          userName: userNameRef.current,
        })
      ) {
        client.connectSse(streamUrl);
      } else {
        client.releaseSse();
      }
    };

    syncSseConnection();

    /** 포그라운드 복귀·AI ON/OFF·진행 MH 변화 시 SSE 재평가 */
    const unsubForeground = subscribeAppForeground((fg) => {
      if (!fg) return;
      syncSseConnection();
    });
    const unsubAiRuntime = subscribeErrandAiRuntime(syncSseConnection);
    const unsubMhWake = subscribeMhWakeSignal(syncSseConnection);

    return () => {
      unsubForeground();
      unsubAiRuntime();
      unsubMhWake();
      client.releaseSse();
    };
  }, [userId, client]);

  useEffect(() => {
    if (!isRealtimePushEnabled()) return;
    if (!userId) return;

    const subs: { unsubscribe: () => void }[] = [];
    subs.push(
      client.subscribe<JobsListRefreshPayload>('jobs_list_refresh', handleJobsRefresh),
    );
    subs.push(client.subscribe<RecruitMhSyncPayload>('recruit_mh_sync', handleRecruitMh));
    subs.push(client.subscribe('banners_update', handleBannersUpdate));
    const uid = String(userId || '').trim();
    if (uid) {
      subs.push(
        client.subscribe<TradeChatUpdatePayload>('trade_chat_update', handleTradeChat),
      );
      subs.push(
        client.subscribe<MessagesV2UpdatePayload>('messages_v2_update', handleMessagesV2),
      );
      /** 배민식 AI 배차 제안 — login 타깃 SSE → Host/훅이 offer/active 조회 */
      subs.push(
        client.subscribe<{ listingId?: string; targetLoginIds?: string[] }>(
          'errand_dispatch_offer',
          (event) => {
            const myLogin = (resolveEffectiveLoginId(uid) || uid).toLowerCase();
            const uidLower = String(uid || '').trim().toLowerCase();
            const targets = Array.isArray(event?.payload?.targetLoginIds)
              ? event.payload.targetLoginIds.map((x) => String(x || '').toLowerCase())
              : null;
            /** loginId·userId 둘 다 허용 — 불일치로 SSE 드롭되던 케이스 방지 */
            if (
              targets &&
              targets.length &&
              !targets.includes(myLogin) &&
              !(uidLower && targets.includes(uidLower))
            ) {
              return;
            }
            try {
              window.dispatchEvent(
                new CustomEvent('ilkkun_errand_dispatch_offer', {
                  detail: event?.payload || {},
                }),
              );
            } catch {
              /* ignore */
            }
          },
        ),
      );
      subs.push(
        client.subscribe<{ listingId?: string; uiRouteCoordinates?: unknown }>(
          'errand_route_update',
          (event) => {
            const listingId = String(event?.payload?.listingId || '').trim();
            if (!listingId) return;
            setErrandLiveRoute(listingId, event.payload?.uiRouteCoordinates);
          },
        ),
      );
    }

    return () => {
      for (const s of subs) s.unsubscribe();
    };
  }, [userId, handleJobsRefresh, handleRecruitMh, handleTradeChat, handleMessagesV2, handleBannersUpdate, client]);
}
