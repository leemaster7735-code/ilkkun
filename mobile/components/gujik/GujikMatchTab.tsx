/**

 * 구직매칭 탭 — 구직 전용 API·UI만 사용.

 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { gujikApi } from '../../services/gujik/gujikApi';
import {
  mergeGujikLocalMatchRowsIntoList,
  mergeGujikMatchPeekRowsIntoList,
} from '../../services/gujik/gujikMatchConfirm';
import { snapshotGujikMatchHistoryPeekCache } from '../../services/gujik/gujikRepoAccess';
import {
  readCurrentLoginId,
  resolveEffectiveLoginId,
} from '../../services/gujik/gujikPlatform';

import { getItemId } from '../mobile/utils/itemHelpers';

import GujikMatchHistoryListRow, {

  isGujikMatchHistoryHandshakeRow,

} from './GujikMatchHistoryListRow';

import { prepareGujikMatchTabRows, hydrateMissingGujikMatchTabOrigins } from '../../services/gujik/gujikMatchTabPrep';

import { filterGujikMatchTabVisibleRow } from '../../services/gujik/gujikMatchTabFilter';
import { isGujikMatchTabEndedRow } from '../../services/gujik/gujikMatchEnded';

import {
  findOriginListing,
  gujikMhPairRowIds,
  gujikMhPairBaseId,
  pickGujikMhHandshakeSyncFields,
  isRecruitMatchHistoryListRow,
  mergeRecruitMhDisplaySnapshotsFromPrev,
  resolveGujikMatchViewerParticipantRole,
  resolveOriginListingForRecruit,
  upsertRecruitMatchHistoryInList,
} from '../../services/gujik/matchDetail/gujikMatchTabFacade';

import { filterOutDeletedGujikJobsPreservingReappliedMatchHistory } from '../../services/gujik/gujikMatchHistoryVisibility';

import { subscribeGujikMhSync } from '../../services/gujik/gujikMhSync';
import { dispatchGujikMhSync } from '../../services/gujik/gujikMhSyncEvents';

import { filterRowsByRemovedJobIds, useGujikJobsLiveSync } from '../../services/gujik/gujikJobsLiveSync';

import { markJobDeletedLocally } from '../../services/gujik/gujikDeletedJobs';

import * as gujikMatchSvc from '../../services/gujik/gujikMatchServices';

const GUJIK_MATCH_SERVICES = {
  buildMatchCancelPayload: gujikMatchSvc.buildGujikMatchCancelPayload,
  markMatchCancelledLocally: gujikMatchSvc.markGujikMatchCancelledLocally,
  applyOptimisticMatchCancel: gujikMatchSvc.applyOptimisticGujikMatchCancel,
  syncMatchCancelToServer: gujikMatchSvc.syncGujikMatchCancelToServer,
  applyMatchCancelOriginToItems: gujikMatchSvc.applyGujikMatchCancelOriginToItems,
  syncMatchApplicantAckToServer: gujikMatchSvc.syncGujikMatchApplicantAckToServer,
  buildMatchOwnerSchedulePayload: gujikMatchSvc.buildGujikMatchOwnerSchedulePayload,
  syncMatchOwnerScheduleToServer: gujikMatchSvc.syncGujikMatchOwnerScheduleToServer,
  syncMatchOwnerReviewConfirmToServer: gujikMatchSvc.syncGujikMatchOwnerReviewConfirmToServer,
  buildMatchFinalizePayload: gujikMatchSvc.buildGujikMatchFinalizePayload,
  syncMatchFinalizeToServer: gujikMatchSvc.syncGujikMatchFinalizeToServer,
  applyMatchFinalizeToItems: gujikMatchSvc.applyGujikMatchFinalizeToItems,
};

import type { GujikInterviewScheduleValue } from './modals/GujikInterviewScheduleModal';

import { buildGujikChatOpenPayload, ensureRecruitMatchTradeRoomFromPayload } from '../../services/gujik/gujikChatPayload';

import type { GujikChatOpenPayload } from '../../services/gujik/gujikChatTypes';

import { showAppAlert } from '../../services/ui/appAlertStore';
import GujikMatchTabDateFilter from './GujikMatchTabDateFilter';
import { useGujikMatchTabDateSearch } from '../../hooks/useGujikMatchTabDateSearch';
import { gujikMatchTabPassesDateFilter } from '../../services/gujik/gujikMatchTabDateFilter';
import { GUJIK_PAGE_ACCENT } from './theme/gujikPageTheme';
import { resolveGujikMatchDetailPageTitle } from '../../services/gujik/gujikUiCanonical';

import type { UserRole } from '../../types';

import { useGujikPageContext } from './context/GujikPageContext';



const GujikMatchHistoryDetailModal = lazy(

  () => import('./modals/GujikMatchHistoryDetailModal'),

);

const GujikChatShell = lazy(() => import('./GujikChatShell'));



export type GujikMatchTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  refreshToken?: number;

};



function seedGujikMatchTabItemsFromPeek(): Record<string, unknown>[] {
  const peek = snapshotGujikMatchHistoryPeekCache();
  if (!peek?.length) return [];
  const merged = mergeGujikMatchPeekRowsIntoList([]);
  return prepareGujikMatchTabRows(
    filterOutDeletedGujikJobsPreservingReappliedMatchHistory(merged),
  );
}

async function fetchGujikMatchTabCoreRows(
  bustLiveCache: boolean,
): Promise<Record<string, unknown>[]> {
  const matches = await gujikApi
    .fetchGujikMatchHistories({ clearOfflineCache: bustLiveCache })
    .catch(() => [] as Record<string, unknown>[]);
  return mergeGujikMatchPeekRowsIntoList(matches as Record<string, unknown>[]);
}

async function enrichGujikMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Promise<Record<string, unknown>[]> {
  return hydrateMissingGujikMatchTabOrigins(rows, (id) =>
    gujikApi.fetchGujikPostingDetail(id).then((row) => row as Record<string, unknown>),
  );
}

function paintGujikMatchTabItems(raw: ReadonlyArray<Record<string, unknown>>): Record<string, unknown>[] {
  return prepareGujikMatchTabRows(
    filterOutDeletedGujikJobsPreservingReappliedMatchHistory(raw),
  );
}



const GujikMatchTab: React.FC<GujikMatchTabProps> = ({

  userName,

  userRole,

  authUserId,

  active = true,

  refreshToken = 0,

}) => {

  const initialItemsRef = useRef<Record<string, unknown>[] | null>(null);
  const readInitialItems = () => {
    if (!initialItemsRef.current) {
      initialItemsRef.current = seedGujikMatchTabItemsFromPeek();
    }
    return initialItemsRef.current;
  };

  const gujikCtx = useGujikPageContext();

  const effectiveRefresh = refreshToken || gujikCtx.matchTabRefresh;
  const pendingMatchRef = useRef(gujikCtx.pendingMatchConfirm);
  pendingMatchRef.current = gujikCtx.pendingMatchConfirm;

  const [items, setItems] = useState<Record<string, unknown>[]>(() => readInitialItems());

  const [loading, setLoading] = useState(false);

  const [detailCtx, setDetailCtx] = useState<Record<string, unknown> | null>(null);

  const [chatPayload, setChatPayload] = useState<GujikChatOpenPayload | null>(null);

  const { setMatchDetailOpen, registerMatchDetailCloser, setMatchDetailPageTitle } = gujikCtx;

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

  const loadedOnceRef = useRef(readInitialItems().length > 0);



  const load = useCallback(

    async (opts?: { bustLiveCache?: boolean; silent?: boolean }) => {

      const silent = opts?.silent === true || itemsRef.current.length > 0;

      if (loadInFlightRef.current) return;

      loadInFlightRef.current = true;

      if (!silent) setLoading(true);

      const bust = opts?.bustLiveCache === true;

      try {

        const coreRows = await fetchGujikMatchTabCoreRows(bust);
        const pending = pendingMatchRef.current;
        const rawFast = pending
          ? mergeGujikLocalMatchRowsIntoList(coreRows, pending)
          : coreRows;
        if (pending) gujikCtx.consumePendingMatchConfirm();

        const paintedFast = paintGujikMatchTabItems(rawFast);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFast));
        loadedOnceRef.current = true;
        if (!silent) setLoading(false);

        const enriched = await enrichGujikMatchTabRows(rawFast);
        const paintedFull = paintGujikMatchTabItems(enriched);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFull));

      } catch (e) {

        console.warn('[GujikMatchTab] load error', e);

      } finally {

        loadInFlightRef.current = false;

        setLoading(false);

      }

    },

    [gujikCtx.consumePendingMatchConfirm],

  );



  useEffect(() => {

    if (!active) return;

    void load({ bustLiveCache: true, silent: loadedOnceRef.current });

  }, [active, effectiveRefresh, load]);



  useGujikJobsLiveSync({
    pageTitle: '구인',
    enabled: active,
    onRemoveIds: (ids) => {
      for (const id of ids) markJobDeletedLocally(id);
      setItems((prev) =>
        prepareGujikMatchTabRows(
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

    return subscribeGujikMhSync((detail) => {

      const removeIds = [
        ...(detail.matchHistoryIdsToRemove || []),
        ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
        ...(detail.cancelled && detail.matchHistory
          ? gujikMhPairRowIds(String(getItemId(detail.matchHistory)))
          : []),
      ]
        .flatMap((id) => [...gujikMhPairRowIds(String(id)), String(id).trim()])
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
          const sync = pickGujikMhHandshakeSyncFields(mhRow);
          const pairBase = gujikMhPairBaseId(String(getItemId(mhRow)));
          if (pairBase && Object.keys(sync).length > 0) {
            next = next.map((row) => {
              if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return row;
              if (gujikMhPairBaseId(String(getItemId(row))) !== pairBase) return row;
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

        return prepareGujikMatchTabRows(next);

      });

    });

  }, []);



  const resolvedAuthUserId = resolveEffectiveLoginId(
    String(authUserId || gujikCtx.viewer.authUserId || readCurrentLoginId() || '').trim(),
  );

  const viewer = useMemo(
    () => ({
      userName,
      authUserId: resolvedAuthUserId || undefined,
      userRole,
    }),
    [userName, resolvedAuthUserId, userRole],
  );

  useEffect(() => {
    if (!detailCtx) {
      setMatchDetailPageTitle('');
      return;
    }
    const { isApplicant, isOwner } = resolveGujikMatchViewerParticipantRole(detailCtx, items, viewer);
    const role = isOwner ? 'owner' : isApplicant ? 'applicant' : null;
    setMatchDetailPageTitle(resolveGujikMatchDetailPageTitle(role));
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
      const svc = GUJIK_MATCH_SERVICES;
      const payload = svc.buildMatchCancelPayload(row, viewer, originRow);
      svc.markMatchCancelledLocally(row, payload);
      setItems((prev) => svc.applyOptimisticMatchCancel(prev, payload).nextItems);
      if (opts?.closeDetail) setDetailCtx(null);
      try {
        const res = await svc.syncMatchCancelToServer(payload);
        if (res?.origin) {
          setItems((prev) => svc.applyMatchCancelOriginToItems(prev, payload, res.origin));
        }
        dispatchGujikMhSync({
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
        console.warn('[GujikMatchTab] cancel failed', e);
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
      const svc = GUJIK_MATCH_SERVICES;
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
        return prepareGujikMatchTabRows(next);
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
    async (row: Record<string, unknown>, schedule: GujikInterviewScheduleValue) => {
      const svc = GUJIK_MATCH_SERVICES;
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
        return prepareGujikMatchTabRows(next);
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
      const svc = GUJIK_MATCH_SERVICES;
      const res = await svc.syncMatchOwnerReviewConfirmToServer(row);
      if (res?.ok === false || !res?.matchHistory) return false;
      const mhRow = { ...res.matchHistory, isMatchHistory: true } as Record<string, unknown>;
      setItems((prev) =>
        prepareGujikMatchTabRows(upsertRecruitMatchHistoryInList(prev, mhRow)),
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
      const svc = GUJIK_MATCH_SERVICES;
      const payload = svc.buildMatchFinalizePayload(row, items);
      try {
        const res = await svc.syncMatchFinalizeToServer(payload, { userName });
        if (res?.ok === false) return false;
        const syncFields =
          res.matchHistory && typeof res.matchHistory === 'object'
            ? pickGujikMhHandshakeSyncFields(res.matchHistory)
            : null;
        const pairBase = gujikMhPairBaseId(String(getItemId(row)));
        setItems((prev) => {
          let next = svc.applyMatchFinalizeToItems(prev, payload, res) as Record<
            string,
            unknown
          >[];
          if (syncFields && pairBase) {
            next = next.map((r) => {
              if ((r as { isMatchHistory?: boolean }).isMatchHistory !== true) return r;
              if (gujikMhPairBaseId(String(getItemId(r))) !== pairBase) return r;
              return { ...r, ...syncFields };
            });
          }
          return prepareGujikMatchTabRows(next);
        });
        if (res.matchHistory) {
          const mh = res.matchHistory as Record<string, unknown>;
          dispatchGujikMhSync({
            matchHistoryId: String(getItemId(mh) || payload.matchHistoryId),
            matchHistory: mh,
            origin: res.origin,
          });
          setDetailCtx(null);
        }
        return true;
      } catch (e) {
        console.warn('[GujikMatchTab] finalize failed', e);
        return false;
      }
    },
    [items, userName],
  );

  const handleOpenMatchChat = useCallback(() => {
    if (!detailCtx) return;
    try {
      const payload = buildGujikChatOpenPayload({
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
      console.warn('[GujikMatchTab] chat open failed', e);
      showAppAlert(
        e instanceof Error && e.message.trim()
          ? e.message.trim()
          : '채팅을 열 수 없습니다.',
      );
    }
  }, [detailCtx, detailOriginRow, items, userName, resolvedAuthUserId, userRole]);



  const dateSearch = useGujikMatchTabDateSearch();

  const visibleRows = useMemo(() => {
    return items.filter((item) => {
      if (!filterGujikMatchTabVisibleRow(item, { items, viewer })) return false;
      return gujikMatchTabPassesDateFilter(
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
      <GujikMatchTabDateFilter
        startDate={dateSearch.draftStartDate}
        endDate={dateSearch.draftEndDate}
        onStartDateChange={dateSearch.setDraftStartDate}
        onEndDateChange={dateSearch.setDraftEndDate}
        onSearch={dateSearch.applySearch}
        pageAccent={GUJIK_PAGE_ACCENT}
      />

      {loading && items.length === 0 ? (

        <div className="flex items-center justify-center py-20">

          <span className="text-sm text-white/60">로딩 중...</span>

        </div>

      ) : visibleRows.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-white/40">
            {items.length === 0 ? '구직매칭 내역이 없습니다' : '조건에 맞는 내역이 없습니다'}
          </p>
        </div>

      ) : (

        <div className="w-full min-w-0 max-w-none space-y-3 pt-1">

          {visibleRows.map((item, index) =>

            isGujikMatchHistoryHandshakeRow(item) ? (

              <GujikMatchHistoryListRow

                key={String(getItemId(item) || index)}

                item={item}

                items={items}

                userName={userName}

                authUserId={resolvedAuthUserId}

                onClick={() => {
                  if (isGujikMatchTabEndedRow(item as Record<string, unknown>)) return;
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

        <GujikMatchHistoryDetailModal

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

          <GujikChatShell

            payload={chatPayload}

            onBack={() => setChatPayload(null)}

            variant="overlay"

          />

        </Suspense>

      ) : null}

    </div>

  );

};



export default GujikMatchTab;

