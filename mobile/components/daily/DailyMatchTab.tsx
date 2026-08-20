/**

 * 일당매칭 탭 — 일당 전용 API·UI만 사용.

 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { dailyApi } from '../../services/daily/dailyApi';
import {
  mergeDailyLocalMatchRowsIntoList,
  mergeDailyMatchPeekRowsIntoList,
} from '../../services/daily/dailyMatchConfirm';
import { snapshotDailyMatchHistoryPeekCache } from '../../services/daily/dailyRepoAccess';
import {
  readCurrentLoginId,
  resolveEffectiveLoginId,
} from '../../services/daily/dailyPlatform';

import { getItemId } from '../mobile/utils/itemHelpers';

import DailyMatchHistoryListRow, {

  isDailyMatchHistoryHandshakeRow,

} from './DailyMatchHistoryListRow';

import { prepareDailyMatchTabRows, hydrateMissingDailyMatchTabOrigins } from '../../services/daily/dailyMatchTabPrep';

import { filterDailyMatchTabVisibleRow } from '../../services/daily/dailyMatchTabFilter';
import { isDailyMatchTabEndedRow } from '../../services/daily/dailyMatchEnded';

import {
  findOriginListing,
  dailyMhPairRowIds,
  dailyMhPairBaseId,
  pickDailyMhHandshakeSyncFields,
  isRecruitMatchHistoryListRow,
  mergeRecruitMhDisplaySnapshotsFromPrev,
  resolveDailyMatchViewerParticipantRole,
  resolveOriginListingForRecruit,
  upsertRecruitMatchHistoryInList,
} from '../../services/daily/matchDetail/dailyMatchTabFacade';

import { filterOutDeletedDailyJobsPreservingReappliedMatchHistory } from '../../services/daily/dailyMatchHistoryVisibility';

import { subscribeDailyMhSync } from '../../services/daily/dailyMhSync';
import { dispatchDailyMhSync } from '../../services/daily/dailyMhSyncEvents';

import { filterRowsByRemovedJobIds, useDailyJobsLiveSync } from '../../services/daily/dailyJobsLiveSync';

import { markJobDeletedLocally } from '../../services/daily/dailyDeletedJobs';

import * as dailyMatchSvc from '../../services/daily/dailyMatchServices';

const DAILY_MATCH_SERVICES = {
  buildMatchCancelPayload: dailyMatchSvc.buildDailyMatchCancelPayload,
  markMatchCancelledLocally: dailyMatchSvc.markDailyMatchCancelledLocally,
  applyOptimisticMatchCancel: dailyMatchSvc.applyOptimisticDailyMatchCancel,
  syncMatchCancelToServer: dailyMatchSvc.syncDailyMatchCancelToServer,
  applyMatchCancelOriginToItems: dailyMatchSvc.applyDailyMatchCancelOriginToItems,
  syncMatchApplicantAckToServer: dailyMatchSvc.syncDailyMatchApplicantAckToServer,
  buildMatchOwnerSchedulePayload: dailyMatchSvc.buildDailyMatchOwnerSchedulePayload,
  syncMatchOwnerScheduleToServer: dailyMatchSvc.syncDailyMatchOwnerScheduleToServer,
  syncMatchOwnerReviewConfirmToServer: dailyMatchSvc.syncDailyMatchOwnerReviewConfirmToServer,
  buildMatchFinalizePayload: dailyMatchSvc.buildDailyMatchFinalizePayload,
  syncMatchFinalizeToServer: dailyMatchSvc.syncDailyMatchFinalizeToServer,
  applyMatchFinalizeToItems: dailyMatchSvc.applyDailyMatchFinalizeToItems,
};

import type { DailyInterviewScheduleValue } from './modals/DailyInterviewScheduleModal';

import { buildDailyChatOpenPayload, ensureRecruitMatchTradeRoomFromPayload } from '../../services/daily/dailyChatPayload';

import type { DailyChatOpenPayload } from '../../services/daily/dailyChatTypes';

import { showAppAlert } from '../../services/ui/appAlertStore';
import DailyMatchTabDateFilter from './DailyMatchTabDateFilter';
import { useDailyMatchTabDateSearch } from '../../hooks/useDailyMatchTabDateSearch';
import { dailyMatchTabPassesDateFilter } from '../../services/daily/dailyMatchTabDateFilter';
import { DAILY_PAGE_ACCENT } from './theme/dailyPageTheme';
import { resolveDailyMatchDetailPageTitle } from '../../services/daily/dailyUiCanonical';

import type { UserRole } from '../../types';

import { useDailyPageContext } from './context/DailyPageContext';



const DailyMatchHistoryDetailModal = lazy(

  () => import('./modals/DailyMatchHistoryDetailModal'),

);

const DailyChatShell = lazy(() => import('./DailyChatShell'));



export type DailyMatchTabProps = {

  userName?: string;

  userRole?: UserRole | null;

  authUserId?: string;

  active?: boolean;

  refreshToken?: number;

};



function seedDailyMatchTabItemsFromPeek(): Record<string, unknown>[] {
  const peek = snapshotDailyMatchHistoryPeekCache();
  if (!peek?.length) return [];
  const merged = mergeDailyMatchPeekRowsIntoList([]);
  return prepareDailyMatchTabRows(
    filterOutDeletedDailyJobsPreservingReappliedMatchHistory(merged),
  );
}

async function fetchDailyMatchTabCoreRows(
  bustLiveCache: boolean,
): Promise<Record<string, unknown>[]> {
  const matches = await dailyApi
    .fetchDailyMatchHistories({ clearOfflineCache: bustLiveCache })
    .catch(() => [] as Record<string, unknown>[]);
  return mergeDailyMatchPeekRowsIntoList(matches as Record<string, unknown>[]);
}

async function enrichDailyMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Promise<Record<string, unknown>[]> {
  return hydrateMissingDailyMatchTabOrigins(rows, (id) =>
    dailyApi.fetchDailyPostingDetail(id).then((row) => row as Record<string, unknown>),
  );
}

function paintDailyMatchTabItems(raw: ReadonlyArray<Record<string, unknown>>): Record<string, unknown>[] {
  return prepareDailyMatchTabRows(
    filterOutDeletedDailyJobsPreservingReappliedMatchHistory(raw),
  );
}



const DailyMatchTab: React.FC<DailyMatchTabProps> = ({

  userName,

  userRole,

  authUserId,

  active = true,

  refreshToken = 0,

}) => {

  const initialItemsRef = useRef<Record<string, unknown>[] | null>(null);
  const readInitialItems = () => {
    if (!initialItemsRef.current) {
      initialItemsRef.current = seedDailyMatchTabItemsFromPeek();
    }
    return initialItemsRef.current;
  };

  const dailyCtx = useDailyPageContext();

  const effectiveRefresh = refreshToken || dailyCtx.matchTabRefresh;
  const pendingMatchRef = useRef(dailyCtx.pendingMatchConfirm);
  pendingMatchRef.current = dailyCtx.pendingMatchConfirm;

  const [items, setItems] = useState<Record<string, unknown>[]>(() => readInitialItems());

  const [loading, setLoading] = useState(false);

  const [detailCtx, setDetailCtx] = useState<Record<string, unknown> | null>(null);

  const [chatPayload, setChatPayload] = useState<DailyChatOpenPayload | null>(null);

  const { setMatchDetailOpen, registerMatchDetailCloser, setMatchDetailPageTitle } = dailyCtx;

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

        const coreRows = await fetchDailyMatchTabCoreRows(bust);
        const pending = pendingMatchRef.current;
        const rawFast = pending
          ? mergeDailyLocalMatchRowsIntoList(coreRows, pending)
          : coreRows;
        if (pending) dailyCtx.consumePendingMatchConfirm();

        const paintedFast = paintDailyMatchTabItems(rawFast);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFast));
        loadedOnceRef.current = true;
        if (!silent) setLoading(false);

        const enriched = await enrichDailyMatchTabRows(rawFast);
        const paintedFull = paintDailyMatchTabItems(enriched);
        setItems((prev) => mergeRecruitMhDisplaySnapshotsFromPrev(prev, paintedFull));

      } catch (e) {

        console.warn('[DailyMatchTab] load error', e);

      } finally {

        loadInFlightRef.current = false;

        setLoading(false);

      }

    },

    [dailyCtx.consumePendingMatchConfirm],

  );



  useEffect(() => {

    if (!active) return;

    void load({ bustLiveCache: true, silent: loadedOnceRef.current });

  }, [active, effectiveRefresh, load]);



  useDailyJobsLiveSync({
    pageTitle: '구인',
    enabled: active,
    onRemoveIds: (ids) => {
      for (const id of ids) markJobDeletedLocally(id);
      setItems((prev) =>
        prepareDailyMatchTabRows(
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

    return subscribeDailyMhSync((detail) => {

      const removeIds = [
        ...(detail.matchHistoryIdsToRemove || []),
        ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
        ...(detail.cancelled && detail.matchHistory
          ? dailyMhPairRowIds(String(getItemId(detail.matchHistory)))
          : []),
      ]
        .flatMap((id) => [...dailyMhPairRowIds(String(id)), String(id).trim()])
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
          const sync = pickDailyMhHandshakeSyncFields(mhRow);
          const pairBase = dailyMhPairBaseId(String(getItemId(mhRow)));
          if (pairBase && Object.keys(sync).length > 0) {
            next = next.map((row) => {
              if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return row;
              if (dailyMhPairBaseId(String(getItemId(row))) !== pairBase) return row;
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

        return prepareDailyMatchTabRows(next);

      });

    });

  }, []);



  const resolvedAuthUserId = resolveEffectiveLoginId(
    String(authUserId || dailyCtx.viewer.authUserId || readCurrentLoginId() || '').trim(),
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
    const { isApplicant, isOwner } = resolveDailyMatchViewerParticipantRole(detailCtx, items, viewer);
    const role = isOwner ? 'owner' : isApplicant ? 'applicant' : null;
    setMatchDetailPageTitle(resolveDailyMatchDetailPageTitle(role));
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
      const svc = DAILY_MATCH_SERVICES;
      const payload = svc.buildMatchCancelPayload(row, viewer, originRow);
      svc.markMatchCancelledLocally(row, payload);
      setItems((prev) => svc.applyOptimisticMatchCancel(prev, payload).nextItems);
      if (opts?.closeDetail) setDetailCtx(null);
      try {
        const res = await svc.syncMatchCancelToServer(payload);
        if (res?.origin) {
          setItems((prev) => svc.applyMatchCancelOriginToItems(prev, payload, res.origin));
        }
        dispatchDailyMhSync({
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
        console.warn('[DailyMatchTab] cancel failed', e);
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
      const svc = DAILY_MATCH_SERVICES;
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
        return prepareDailyMatchTabRows(next);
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
    async (row: Record<string, unknown>, schedule: DailyInterviewScheduleValue) => {
      const svc = DAILY_MATCH_SERVICES;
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
        return prepareDailyMatchTabRows(next);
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
      const svc = DAILY_MATCH_SERVICES;
      const res = await svc.syncMatchOwnerReviewConfirmToServer(row);
      if (res?.ok === false || !res?.matchHistory) return false;
      const mhRow = { ...res.matchHistory, isMatchHistory: true } as Record<string, unknown>;
      setItems((prev) =>
        prepareDailyMatchTabRows(upsertRecruitMatchHistoryInList(prev, mhRow)),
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
      const svc = DAILY_MATCH_SERVICES;
      const payload = svc.buildMatchFinalizePayload(row, items);
      try {
        const res = await svc.syncMatchFinalizeToServer(payload, { userName });
        if (res?.ok === false) return false;
        const syncFields =
          res.matchHistory && typeof res.matchHistory === 'object'
            ? pickDailyMhHandshakeSyncFields(res.matchHistory)
            : null;
        const pairBase = dailyMhPairBaseId(String(getItemId(row)));
        setItems((prev) => {
          let next = svc.applyMatchFinalizeToItems(prev, payload, res) as Record<
            string,
            unknown
          >[];
          if (syncFields && pairBase) {
            next = next.map((r) => {
              if ((r as { isMatchHistory?: boolean }).isMatchHistory !== true) return r;
              if (dailyMhPairBaseId(String(getItemId(r))) !== pairBase) return r;
              return { ...r, ...syncFields };
            });
          }
          return prepareDailyMatchTabRows(next);
        });
        if (res.matchHistory) {
          const mh = res.matchHistory as Record<string, unknown>;
          dispatchDailyMhSync({
            matchHistoryId: String(getItemId(mh) || payload.matchHistoryId),
            matchHistory: mh,
            origin: res.origin,
          });
          setDetailCtx(null);
        }
        return true;
      } catch (e) {
        console.warn('[DailyMatchTab] finalize failed', e);
        return false;
      }
    },
    [items, userName],
  );

  const handleOpenMatchChat = useCallback(() => {
    if (!detailCtx) return;
    try {
      const payload = buildDailyChatOpenPayload({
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
      console.warn('[DailyMatchTab] chat open failed', e);
      showAppAlert(
        e instanceof Error && e.message.trim()
          ? e.message.trim()
          : '채팅을 열 수 없습니다.',
      );
    }
  }, [detailCtx, detailOriginRow, items, userName, resolvedAuthUserId, userRole]);



  const dateSearch = useDailyMatchTabDateSearch();

  const visibleRows = useMemo(() => {
    return items.filter((item) => {
      if (!filterDailyMatchTabVisibleRow(item, { items, viewer })) return false;
      return dailyMatchTabPassesDateFilter(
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
      <DailyMatchTabDateFilter
        startDate={dateSearch.draftStartDate}
        endDate={dateSearch.draftEndDate}
        onStartDateChange={dateSearch.setDraftStartDate}
        onEndDateChange={dateSearch.setDraftEndDate}
        onSearch={dateSearch.applySearch}
        pageAccent={DAILY_PAGE_ACCENT}
      />

      {loading && items.length === 0 ? (

        <div className="flex items-center justify-center py-20">

          <span className="text-sm text-white/60">로딩 중...</span>

        </div>

      ) : visibleRows.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-white/40">
            {items.length === 0 ? '일당매칭 내역이 없습니다' : '조건에 맞는 내역이 없습니다'}
          </p>
        </div>

      ) : (

        <div className="w-full min-w-0 max-w-none space-y-3 pt-1">

          {visibleRows.map((item, index) =>

            isDailyMatchHistoryHandshakeRow(item) ? (

              <DailyMatchHistoryListRow

                key={String(getItemId(item) || index)}

                item={item}

                items={items}

                userName={userName}

                authUserId={resolvedAuthUserId}

                onClick={() => {
                  if (isDailyMatchTabEndedRow(item as Record<string, unknown>)) return;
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

        <DailyMatchHistoryDetailModal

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

          <DailyChatShell

            payload={chatPayload}

            onBack={() => setChatPayload(null)}

            variant="overlay"

          />

        </Suspense>

      ) : null}

    </div>

  );

};



export default DailyMatchTab;

