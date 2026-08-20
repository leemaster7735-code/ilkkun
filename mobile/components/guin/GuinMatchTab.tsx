/**

 * 구인매칭 탭 — 구인 전용 API·UI만 사용.

 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { guinApi } from '../../services/guin/guinApi';
import {
  mergeGuinLocalMatchRowsIntoList,
  mergeGuinMatchPeekRowsIntoList,
} from '../../services/guin/guinMatchConfirm';
import { snapshotGuinMatchHistoryPeekCache } from '../../services/guin/guinRepoAccess';
import {
  readCurrentLoginId,
  resolveEffectiveLoginId,
} from '../../services/guin/guinPlatform';

import { getItemId } from '../mobile/utils/itemHelpers';

import GuinMatchHistoryListRow, {

  isGuinMatchHistoryHandshakeRow,

} from './GuinMatchHistoryListRow';

import { prepareGuinMatchTabRows, hydrateMissingGuinMatchTabOrigins } from '../../services/guin/guinMatchTabPrep';

import { filterGuinMatchTabVisibleRow } from '../../services/guin/guinMatchTabFilter';
import { isGuinMatchTabEndedRow } from '../../services/guin/guinMatchEnded';

import {
  findOriginListing,
  guinMhPairRowIds,
  guinMhPairBaseId,
  pickGuinMhHandshakeSyncFields,
  isRecruitMatchHistoryListRow,
  mergeRecruitMhDisplaySnapshotsFromPrev,
  resolveGuinMatchViewerParticipantRole,
  resolveOriginListingForRecruit,
  upsertRecruitMatchHistoryInList,
} from '../../services/guin/matchDetail/guinMatchTabFacade';

import { filterOutDeletedGuinJobsPreservingReappliedMatchHistory } from '../../services/guin/guinMatchHistoryVisibility';

import { subscribeGuinMhSync } from '../../services/guin/guinMhSync';
import { dispatchGuinMhSync } from '../../services/guin/guinMhSyncEvents';

import { filterRowsByRemovedJobIds, useGuinJobsLiveSync } from '../../services/guin/guinJobsLiveSync';

import { markJobDeletedLocally } from '../../services/guin/guinDeletedJobs';

import * as guinMatchSvc from '../../services/guin/guinMatchServices';

const GUIN_MATCH_SERVICES = {
  buildMatchCancelPayload: guinMatchSvc.buildGuinMatchCancelPayload,
  markMatchCancelledLocally: guinMatchSvc.markGuinMatchCancelledLocally,
  applyOptimisticMatchCancel: guinMatchSvc.applyOptimisticGuinMatchCancel,
  syncMatchCancelToServer: guinMatchSvc.syncGuinMatchCancelToServer,
  applyMatchCancelOriginToItems: guinMatchSvc.applyGuinMatchCancelOriginToItems,
  syncMatchApplicantAckToServer: guinMatchSvc.syncGuinMatchApplicantAckToServer,
  buildMatchOwnerSchedulePayload: guinMatchSvc.buildGuinMatchOwnerSchedulePayload,
  syncMatchOwnerScheduleToServer: guinMatchSvc.syncGuinMatchOwnerScheduleToServer,
  syncMatchOwnerReviewConfirmToServer: guinMatchSvc.syncGuinMatchOwnerReviewConfirmToServer,
  buildMatchFinalizePayload: guinMatchSvc.buildGuinMatchFinalizePayload,
  syncMatchFinalizeToServer: guinMatchSvc.syncGuinMatchFinalizeToServer,
  applyMatchFinalizeToItems: guinMatchSvc.applyGuinMatchFinalizeToItems,
};

import type { GuinInterviewScheduleValue } from './modals/GuinInterviewScheduleModal';

import { buildGuinChatOpenPayload, closeGuinMatchTradeRoomFromRows, ensureRecruitMatchTradeRoomFromPayload } from '../../services/guin/guinChatPayload';

import type { GuinChatOpenPayload } from '../../services/guin/guinChatTypes';

import { showAppAlert } from '../../services/ui/appAlertStore';
import GuinMatchTabDateFilter from './GuinMatchTabDateFilter';
import { useGuinMatchTabDateSearch } from '../../hooks/useGuinMatchTabDateSearch';
import { guinMatchTabPassesDateFilter } from '../../services/guin/guinMatchTabDateFilter';
import { GUIN_PAGE_ACCENT } from './theme/guinPageTheme';
import { resolveGuinMatchDetailPageTitle } from '../../services/guin/guinUiCanonical';

import type { UserRole } from '../../types';

import { useGuinPageContext } from './context/GuinPageContext';



const GuinMatchHistoryDetailModal = lazy(

  () => import('./modals/GuinMatchHistoryDetailModal'),

);

const GuinChatShell = lazy(() => import('./GuinChatShell'));



export type GuinMatchTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  refreshToken?: number;

};



function seedGuinMatchTabItemsFromPeek(): Record<string, unknown>[] {
  const peek = snapshotGuinMatchHistoryPeekCache();
  if (!peek?.length) return [];
  const merged = mergeGuinMatchPeekRowsIntoList([]);
  return prepareGuinMatchTabRows(
    filterOutDeletedGuinJobsPreservingReappliedMatchHistory(merged),
  );
}

async function fetchGuinMatchTabCoreRows(
  bustLiveCache: boolean,
): Promise<Record<string, unknown>[]> {
  const matches = await guinApi
    .fetchGuinMatchHistories({ clearOfflineCache: bustLiveCache })
    .catch(() => [] as Record<string, unknown>[]);
  return mergeGuinMatchPeekRowsIntoList(matches as Record<string, unknown>[]);
}

async function enrichGuinMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Promise<Record<string, unknown>[]> {
  return hydrateMissingGuinMatchTabOrigins(rows, (id) =>
    guinApi.fetchGuinPostingDetail(id).then((row) => row as Record<string, unknown>),
  );
}

function paintGuinMatchTabItems(raw: ReadonlyArray<Record<string, unknown>>): Record<string, unknown>[] {
  return prepareGuinMatchTabRows(
    filterOutDeletedGuinJobsPreservingReappliedMatchHistory(raw),
  );
}



const GuinMatchTab: React.FC<GuinMatchTabProps> = ({

  userName,

  userRole,

  authUserId,

  active = true,

  refreshToken = 0,

}) => {

  const initialItemsRef = useRef<Record<string, unknown>[] | null>(null);
  const readInitialItems = () => {
    if (!initialItemsRef.current) {
      initialItemsRef.current = seedGuinMatchTabItemsFromPeek();
    }
    return initialItemsRef.current;
  };

  const guinCtx = useGuinPageContext();

  const effectiveRefresh = refreshToken || guinCtx.matchTabRefresh;
  const pendingMatchRef = useRef(guinCtx.pendingMatchConfirm);
  pendingMatchRef.current = guinCtx.pendingMatchConfirm;

  const [items, setItems] = useState<Record<string, unknown>[]>(() => readInitialItems());

  const [loading, setLoading] = useState(false);

  const [detailCtx, setDetailCtx] = useState<Record<string, unknown> | null>(null);

  const [chatPayload, setChatPayload] = useState<GuinChatOpenPayload | null>(null);
  const ensureChatRoomForMatchRef = useRef<
    (matchRow: Record<string, unknown>, originRow: Record<string, unknown> | null) => void
  >(() => {});

  const { setMatchDetailOpen, registerMatchDetailCloser, setMatchDetailPageTitle } = guinCtx;

  useEffect(() => {
    setMatchDetailOpen(!!detailCtx);
  }, [detailCtx, setMatchDetailOpen]);

  useEffect(() => {
    registerMatchDetailCloser(() => setDetailCtx(null));
    return () => registerMatchDetailCloser(null);
  }, [registerMatchDetailCloser]);

  const itemsRef = useRef<Record<string, unknown>[]>([]);

  itemsRef.current = items;

  const loadInFlightRef = useRef(false);
  const loadQueuedRef = useRef(false);
  const loadedOnceRef = useRef(readInitialItems().length > 0);

  const load = useCallback(

    async (opts?: { bustLiveCache?: boolean; silent?: boolean }) => {

      const silent = opts?.silent === true || itemsRef.current.length > 0;

      if (loadInFlightRef.current) {
        loadQueuedRef.current = true;
        return;
      }

      loadInFlightRef.current = true;

      if (!silent) setLoading(true);

      const bust = opts?.bustLiveCache === true;

      try {

        const coreRows = await fetchGuinMatchTabCoreRows(bust);
        const pending = pendingMatchRef.current;
        const rawFast = pending
          ? mergeGuinLocalMatchRowsIntoList(coreRows, pending)
          : coreRows;
        if (pending) guinCtx.consumePendingMatchConfirm();

        const paintedFast = paintGuinMatchTabItems(rawFast);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFast));
        loadedOnceRef.current = true;
        if (!silent) setLoading(false);

        const enriched = await enrichGuinMatchTabRows(rawFast);
        const paintedFull = paintGuinMatchTabItems(enriched);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFull));

      } catch (e) {

        console.warn('[GuinMatchTab] load error', e);

      } finally {

        loadInFlightRef.current = false;
        setLoading(false);
        if (loadQueuedRef.current) {
          loadQueuedRef.current = false;
          void load({ bustLiveCache: true, silent: true });
        }

      }

    },

    [guinCtx.consumePendingMatchConfirm],

  );



  useEffect(() => {

    if (!active) return;

    void load({ bustLiveCache: true, silent: loadedOnceRef.current });

  }, [active, effectiveRefresh, load]);



  useGuinJobsLiveSync({
    pageTitle: '구인',
    enabled: active,
    onRemoveIds: (ids) => {
      for (const id of ids) markJobDeletedLocally(id);
      setItems((prev) =>
        prepareGuinMatchTabRows(
          filterRowsByRemovedJobIds(prev, ids) as Record<string, unknown>[],
        ),
      );
    },
    onRefresh: (opts) => {
      void load({
        bustLiveCache: opts?.bustLiveCache ?? true,
        silent: true,
      });
    },
  });



  useEffect(() => {

    return subscribeGuinMhSync((detail) => {

      const removeIds = [
        ...(detail.matchHistoryIdsToRemove || []),
        ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
        ...(detail.cancelled && detail.matchHistory
          ? guinMhPairRowIds(String(getItemId(detail.matchHistory)))
          : []),
      ]
        .flatMap((id) => [...guinMhPairRowIds(String(id)), String(id).trim()])
        .filter(Boolean);
      const removeSet = new Set(removeIds);

      for (const id of removeSet) markJobDeletedLocally(id);

      setItems((prev) => {

        let next = prev.filter((row) => !removeSet.has(String(getItemId(row))));

        if (detail.cancelled && detail.origin && typeof detail.origin === 'object') {
          const oid = String(getItemId(detail.origin) || detail.origin.id || '').trim();
          if (oid) {
            next = next.map((row) => {
              if (
                !(row as { isMatchHistory?: boolean }).isMatchHistory &&
                String(getItemId(row)) === oid
              ) {
                return {
                  ...row,
                  ...detail.origin,
                  id: oid,
                  isMatchHistory: false,
                } as Record<string, unknown>;
              }
              return row;
            });
          }
        }

        if (detail.matchHistory && !detail.cancelled) {

          const mhRow = { ...detail.matchHistory, isMatchHistory: true } as Record<string, unknown>;
          const sync = pickGuinMhHandshakeSyncFields(mhRow);
          const pairBase = guinMhPairBaseId(String(getItemId(mhRow)));
          if (pairBase && Object.keys(sync).length > 0) {
            next = next.map((row) => {
              if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return row;
              if (guinMhPairBaseId(String(getItemId(row))) !== pairBase) return row;
              return { ...row, ...sync, id: getItemId(row) };
            }) as Record<string, unknown>[];
          }

          next = upsertRecruitMatchHistoryInList(next, mhRow) as Record<string, unknown>[];

        }

        if (detail.ownerMatchHistory && !detail.cancelled) {

          const ownerRow = {
            ...detail.ownerMatchHistory,
            isMatchHistory: true,
          } as Record<string, unknown>;

          next = upsertRecruitMatchHistoryInList(next, ownerRow) as Record<string, unknown>[];

        }

        return prepareGuinMatchTabRows(next);

      });

      if (detail.cancelled) {
        closeGuinMatchTradeRoomFromRows(
          detail.origin as Record<string, unknown> | undefined,
          (detail.matchHistory as Record<string, unknown> | undefined) || null,
        );
        setChatPayload(null);
      } else if (detail.matchHistory) {
        queueMicrotask(() => {
          ensureChatRoomForMatchRef.current(
            detail.matchHistory as Record<string, unknown>,
            (detail.origin as Record<string, unknown> | undefined) || null,
          );
        });
      }

    });

  }, []);



  const resolvedAuthUserId = resolveEffectiveLoginId(
    String(authUserId || guinCtx.viewer.authUserId || readCurrentLoginId() || '').trim(),
  );

  const viewer = useMemo(
    () => ({
      userName,
      authUserId: resolvedAuthUserId || undefined,
      userRole,
    }),
    [userName, resolvedAuthUserId, userRole],
  );

  const ensureChatRoomForMatch = useCallback(
    (matchRow: Record<string, unknown>, originRow: Record<string, unknown> | null) => {
      try {
        const payload = buildGuinChatOpenPayload({
          matchRow,
          originRow,
          allItems: itemsRef.current,
          userName: userName || '',
          authUserId: resolvedAuthUserId,
          userRole: userRole ? String(userRole) : undefined,
        });
        if (!payload) return;
        ensureRecruitMatchTradeRoomFromPayload(payload);
      } catch (e) {
        console.warn('[GuinMatchTab] ensure match chat room failed', e);
      }
    },
    [userName, resolvedAuthUserId, userRole],
  );
  ensureChatRoomForMatchRef.current = ensureChatRoomForMatch;

  useEffect(() => {
    const pending = guinCtx.pendingMatchConfirm;
    if (!pending) return;
    const mh = (pending.serverMatchHistory ?? pending.matchHistoryRow) as
      | Record<string, unknown>
      | undefined;
    const origin = (pending.serverOrigin ?? pending.originServerPatch) as
      | Record<string, unknown>
      | undefined;
    if (!mh) return;
    ensureChatRoomForMatch(mh, origin && typeof origin === 'object' ? origin : null);
  }, [guinCtx.pendingMatchConfirm, ensureChatRoomForMatch]);

  useEffect(() => {
    if (!detailCtx) {
      setMatchDetailPageTitle('');
      return;
    }
    const { isApplicant, isOwner } = resolveGuinMatchViewerParticipantRole(detailCtx, items, viewer);
    const role = isOwner ? 'owner' : isApplicant ? 'applicant' : null;
    setMatchDetailPageTitle(resolveGuinMatchDetailPageTitle(role));
  }, [detailCtx, items, viewer, setMatchDetailPageTitle]);

  const detailOriginRow = useMemo(() => {

    if (!detailCtx) return null;

    const oid = String((detailCtx as { matchOriginId?: string }).matchOriginId || '').trim();

    if (!oid) return null;

    return (

      resolveOriginListingForRecruit(items, oid, detailCtx) || findOriginListing(items, oid)

    );

  }, [detailCtx, items]);



  useEffect(() => {

    setDetailCtx((cur) => {

      if (!cur) return null;

      const id = String(getItemId(cur));

      const fresh = items.find((r) => String(getItemId(r)) === id);

      return fresh ?? null;

    });

  }, [items]);



  const cancelMatchRow = useCallback(
    async (row: Record<string, unknown>, opts?: { closeDetail?: boolean }) => {
      const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
      const originRow =
        resolveOriginListingForRecruit(items, oid, row) || findOriginListing(items, oid);
      const svc = GUIN_MATCH_SERVICES;
      const payload = svc.buildMatchCancelPayload(row, viewer, originRow);
      svc.markMatchCancelledLocally(row, payload);
      setItems((prev) => svc.applyOptimisticMatchCancel(prev, payload).nextItems);
      closeGuinMatchTradeRoomFromRows(originRow, row);
      setChatPayload(null);
      if (opts?.closeDetail) setDetailCtx(null);
      try {
        const res = await svc.syncMatchCancelToServer(payload);
        if (res?.origin) {
          setItems((prev) => svc.applyMatchCancelOriginToItems(prev, payload, res.origin));
        }
        dispatchGuinMhSync({
          matchHistoryId: payload.matchHistoryId,
          cancelled: true,
          matchHistoryIdsToRemove: payload.pairRowIds,
          origin: {
            ...payload.originPatch,
            id: payload.originId,
            isMatchHistory: false,
          },
        });
      } catch (e) {
        console.warn('[GuinMatchTab] cancel failed', e);
        showAppAlert(
          e instanceof Error && e.message.trim()
            ? e.message.trim()
            : '매칭 취소에 실패했습니다. 잠시 후 다시 시도해 주세요.',
        );
        void load({ bustLiveCache: true, silent: true });
      }
    },
    [items, viewer, load],
  );

  const handleCancelMatch = useCallback(async () => {
    const row = detailCtx;
    if (!row) return;
    await cancelMatchRow(row, { closeDetail: true });
  }, [detailCtx, cancelMatchRow]);

  const handleMatchExpire = useCallback(
    (_row: Record<string, unknown>) => {
      /** 만료 취소는 서버 expireStaleLiveMatches — 클라이언트는 스냅샷 재조회만 */
      void load({ bustLiveCache: true, silent: true });
    },
    [load],
  );

  const handlePollRefresh = useCallback(
    (opts?: { bustLiveCache?: boolean }) => {
      void load({ bustLiveCache: opts?.bustLiveCache ?? true, silent: true });
    },
    [load],
  );



  const handleApplicantMatchAck = useCallback(
    async (row: Record<string, unknown>) => {
      const svc = GUIN_MATCH_SERVICES;
      const res = await svc.syncMatchApplicantAckToServer(row);
      if (res?.ok === false || !res?.matchHistory) return false;
      const mhRow = { ...res.matchHistory, isMatchHistory: true } as Record<string, unknown>;
      setItems((prev) => {
        let next = upsertRecruitMatchHistoryInList(prev, mhRow);
        if (res.ownerMatchHistory) {
          next = upsertRecruitMatchHistoryInList(next, {
            ...res.ownerMatchHistory,
            isMatchHistory: true,
          } as Record<string, unknown>);
        }
        return prepareGuinMatchTabRows(next);
      });
      setDetailCtx((cur) => {
        if (!cur) return cur;
        const curId = String(getItemId(cur));
        const mhId = String(getItemId(mhRow));
        const ownerId = res.ownerMatchHistory
          ? String(getItemId(res.ownerMatchHistory))
          : '';
        if (curId === mhId) return { ...cur, ...res.matchHistory };
        if (ownerId && curId === ownerId) {
          return { ...cur, ...res.ownerMatchHistory };
        }
        return cur;
      });
      return true;
    },
    [],
  );

  const handleOwnerMatchSchedule = useCallback(
    async (row: Record<string, unknown>, schedule: GuinInterviewScheduleValue) => {
      const svc = GUIN_MATCH_SERVICES;
      const payload = svc.buildMatchOwnerSchedulePayload(row, schedule);
      if (!payload) return false;
      const res = await svc.syncMatchOwnerScheduleToServer(payload);
      if (res?.ok === false || !res?.matchHistory) return false;
      const mhRow = { ...res.matchHistory, isMatchHistory: true } as Record<string, unknown>;
      const ownerMh = (res as { ownerMatchHistory?: Record<string, unknown> }).ownerMatchHistory;
      setItems((prev) => {
        let next = upsertRecruitMatchHistoryInList(prev, mhRow);
        if (ownerMh) {
          next = upsertRecruitMatchHistoryInList(next, {
            ...ownerMh,
            isMatchHistory: true,
          } as Record<string, unknown>);
        }
        return prepareGuinMatchTabRows(next);
      });
      setDetailCtx((cur) => {
        if (!cur) return cur;
        const curId = String(getItemId(cur));
        const mhId = String(getItemId(mhRow));
        const ownerId = ownerMh ? String(getItemId(ownerMh)) : '';
        if (curId === mhId) return { ...cur, ...res.matchHistory };
        if (ownerId && curId === ownerId) return { ...cur, ...ownerMh };
        return cur;
      });
      return true;
    },
    [],
  );

  const handleOwnerMatchReviewConfirm = useCallback(
    async (row: Record<string, unknown>) => {
      const svc = GUIN_MATCH_SERVICES;
      const res = await svc.syncMatchOwnerReviewConfirmToServer(row);
      if (res?.ok === false || !res?.matchHistory) return false;
      const mhRow = { ...res.matchHistory, isMatchHistory: true } as Record<string, unknown>;
      setItems((prev) =>
        prepareGuinMatchTabRows(upsertRecruitMatchHistoryInList(prev, mhRow)),
      );
      setDetailCtx((cur) =>
        cur && String(getItemId(cur)) === String(getItemId(row))
          ? { ...cur, ...res.matchHistory }
          : cur,
      );
      return true;
    },
    [],
  );

  const handleOwnerMatchFinalize = useCallback(
    async (row: Record<string, unknown>) => {
      const svc = GUIN_MATCH_SERVICES;
      const payload = svc.buildMatchFinalizePayload(row, items);
      try {
        const res = await svc.syncMatchFinalizeToServer(payload, { userName });
        if (res?.ok === false) return false;
        const syncFields =
          res.matchHistory && typeof res.matchHistory === 'object'
            ? pickGuinMhHandshakeSyncFields(res.matchHistory)
            : null;
        const pairBase = guinMhPairBaseId(String(getItemId(row)));
        setItems((prev) => {
          let next = svc.applyMatchFinalizeToItems(prev, payload, res) as Record<
            string,
            unknown
          >[];
          if (syncFields && pairBase) {
            next = next.map((r) => {
              if ((r as { isMatchHistory?: boolean }).isMatchHistory !== true) return r;
              if (guinMhPairBaseId(String(getItemId(r))) !== pairBase) return r;
              return { ...r, ...syncFields };
            });
          }
          return prepareGuinMatchTabRows(next);
        });
        if (res.matchHistory) {
          const mh = res.matchHistory as Record<string, unknown>;
          dispatchGuinMhSync({
            matchHistoryId: String(getItemId(mh) || payload.matchHistoryId),
            matchHistory: mh,
            origin: res.origin,
          });
          setDetailCtx(null);
        }
        return true;
      } catch (e) {
        console.warn('[GuinMatchTab] finalize failed', e);
        return false;
      }
    },
    [items, userName],
  );

  const handleOpenMatchChat = useCallback(() => {
    if (!detailCtx) return;
    try {
      const payload = buildGuinChatOpenPayload({
        matchRow: detailCtx,
        originRow: detailOriginRow,
        allItems: items,
        userName: userName || '',
        authUserId: resolvedAuthUserId,
        userRole: userRole ? String(userRole) : undefined,
      });
      if (!payload) {
        showAppAlert(
          '채팅을 열 수 없습니다. 매칭 정보가 아직 동기화 중이면 잠시 후 다시 시도해 주세요.',
        );
        return;
      }
      ensureRecruitMatchTradeRoomFromPayload(payload);
      setChatPayload(payload);
    } catch (e) {
      console.warn('[GuinMatchTab] chat open failed', e);
      showAppAlert(
        e instanceof Error && e.message.trim()
          ? e.message.trim()
          : '채팅을 열 수 없습니다.',
      );
    }
  }, [detailCtx, detailOriginRow, items, userName, resolvedAuthUserId, userRole]);



  const dateSearch = useGuinMatchTabDateSearch();

  const visibleRows = useMemo(() => {
    return items.filter((item) => {
      if (!filterGuinMatchTabVisibleRow(item, { items, viewer })) return false;
      return guinMatchTabPassesDateFilter(
        item,
        dateSearch.appliedStartDate,
        dateSearch.appliedEndDate,
      );
    });
  }, [items, viewer, dateSearch.appliedStartDate, dateSearch.appliedEndDate]);



  if (!active) return null;



  return (

    <div
      className={
        detailCtx
          ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
          : 'min-w-0 w-full max-w-none pb-24'
      }
    >
      {!detailCtx ? (
        <>
      <GuinMatchTabDateFilter
        startDate={dateSearch.draftStartDate}
        endDate={dateSearch.draftEndDate}
        onStartDateChange={dateSearch.setDraftStartDate}
        onEndDateChange={dateSearch.setDraftEndDate}
        onSearch={dateSearch.applySearch}
        pageAccent={GUIN_PAGE_ACCENT}
      />

      {loading && items.length === 0 ? (

        <div className="flex items-center justify-center py-20">

          <span className="text-sm text-white/60">로딩 중...</span>

        </div>

      ) : visibleRows.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-white/40">
            {items.length === 0 ? '구인매칭 내역이 없습니다' : '조건에 맞는 내역이 없습니다'}
          </p>
        </div>

      ) : (

        <div className="w-full min-w-0 max-w-none space-y-3 pt-1">

          {visibleRows.map((item, index) =>

            isGuinMatchHistoryHandshakeRow(item) ? (

              <GuinMatchHistoryListRow

                key={String(getItemId(item) || index)}

                item={item}

                items={items}

                userName={userName}

                authUserId={resolvedAuthUserId}

                onClick={() => {
                  if (isGuinMatchTabEndedRow(item as Record<string, unknown>)) return;
                  setDetailCtx(item);
                }}

                onMatchExpire={() => handleMatchExpire(item)}

              />

            ) : null,

          )}

        </div>

      )}

        </>
      ) : null}



      <Suspense fallback={null}>

        <GuinMatchHistoryDetailModal

          isOpen={!!detailCtx}

          onClose={() => setDetailCtx(null)}

          matchRow={detailCtx}

          originRow={detailOriginRow}

          allItems={items}

          userName={userName || ''}

          authUserId={resolvedAuthUserId}
          userRole={userRole ? String(userRole) : undefined}

          onCancelMatch={handleCancelMatch}

          onMatchExpire={handleMatchExpire}

          onApplicantMatchAck={handleApplicantMatchAck}

          onOwnerMatchSchedule={handleOwnerMatchSchedule}

          onOwnerMatchReviewConfirm={handleOwnerMatchReviewConfirm}

          onOwnerMatchFinalize={handleOwnerMatchFinalize}

          onPollRefresh={handlePollRefresh}

          onOpenMatchChat={handleOpenMatchChat}

        />

      </Suspense>



      {chatPayload ? (

        <Suspense fallback={null}>

          <GuinChatShell

            payload={chatPayload}

            onBack={() => setChatPayload(null)}

            variant="overlay"

          />

        </Suspense>

      ) : null}

    </div>

  );

};



export default GuinMatchTab;

