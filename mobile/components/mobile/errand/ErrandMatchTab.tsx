/**
 * 심부름 전용 매칭내역 탭 — SubPageViewListRow·recruitMatchHelpers 미사용.
 * 매칭완료 원글은 구 「심부름완료」/매칭내역 페이지와 동일 카드로 본 탭 하단에 표시.
 */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { isErrandOriginListingRow, errandActivePendingApplicantCount } from '@ilkkun/errand-rules';
import { getItemId } from '../utils/itemHelpers';
import {
  fetchErrandMatchHistories,
  filterErrandMatchTabVisibleRow,
  peekErrandMatchHistories,
} from '../../../services/errand/errandMatchTabApi';
import {
  readErrandPendingMatchHistories,
  reconcileErrandPendingMatchHistories,
  removeErrandPendingMatchHistories,
} from '../../../services/errand/errandPendingMatchHistory';
import {
  mergeErrandMatchTabStorage,
  splitErrandMatchTabStorage,
} from '../../../services/errand/errandMatchTabPrep';
import { ERRAND_MATCH_TAB_PAGE_TITLE } from '../../../services/errand/errandMatchHelpers';
import { upsertErrandMatchHistoryInList } from '../../../services/errand/errandMatchHelpers';
import { readCurrentLoginId } from '../../../services/errand/errandPlatform';
import { filterRowsByRemovedJobIds, useErrandJobsLiveSync } from '../../../services/errand/errandJobsLiveSync';
import { useErrandMatchTabDateSearch } from './useErrandMatchTabDateSearch';
import { dispatchErrandMhSync, subscribeErrandMhSync } from '../../../services/errand/errandMatchMhSync';
import { errandMatchTabPassesDateFilter } from '../../../services/errand/errandMatchTabDateFilter';
import { markJobDeletedLocally, filterOutDeletedJobs } from '../../../services/errand/errandDeletedJobs';
import { unmarkErrandMatchHistoryCancelled } from '../../../services/errand/errandCancelledMatchHistory';
import { ERRAND_PAGE_ACCENT } from './theme/errandPageTheme';
import ErrandMatchTabDateFilter from './ErrandMatchTabDateFilter';
import ErrandMatchHistoryListRow from './ErrandMatchHistoryListRow';
import ErrandCompletedListRow from './ErrandCompletedListRow';
import { buildErrandChatOpenPayload } from '../../../services/errand/errandChatPayload';
import type { ErrandChatOpenPayload } from '../../../services/errand/errandChatTypes';
import { errandRepo } from '../../../services/errand/errandRepoAccess';
import {
  applyErrandMatchCancelServerOriginToItems,
  buildErrandMatchCancelPayload,
  markErrandMatchCancelledLocally,
  syncErrandMatchCancelToServer,
} from '../../../services/errand/errandMatchCancel';
import {
  getErrandAiUiSnapshot,
  getErrandAiUiServerSnapshot,
  subscribeErrandAiRuntimeUi,
} from '../../../services/errand/errandAiAutoDispatchRuntime';
import {
  filterErrandCompletedOriginVisibleRow,
  findCompletedMatchRowForOrigin,
} from '../../../services/errand/errandCompletedTabFilter';
import { isErrandMatchFullyComplete } from '../../../services/errand/errandMatchProgressStatus';
import { refundPointHold } from '../../../services/errand/errandPlatform';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { mergeGlobalErrandMhCache } from '../../../services/errand/errandMatchTabLiveMerge';
import { markErrandAiOriginCoolDown } from '../../../services/errand/errandAiAutoDispatchSession';
import { removeErrandMatchHistoryPeekRows } from '../../../services/errand/errandRepoAccess';
import { syncErrandOriginListingStatusFromProgressCount } from '../../../services/errand/errandListLiveMerge';
import { useErrandApply } from './useErrandApply';

const ErrandMatchHistoryDetailModal = lazy(
  () => import('./modals/ErrandMatchHistoryDetailModal'),
);
const ErrandMatchingModal = lazy(() => import('./modals/ErrandMatchingModal'));
const ErrandCompletedDetailModal = lazy(() => import('./modals/ErrandCompletedDetailModal'));
const ErrandChatShell = lazy(() => import('./ErrandChatShell'));

export type ErrandMatchTabProps = {
  userName?: string;
  userRole?: unknown;
  authUserId?: string;
  active?: boolean;
  onMenuClick?: (menu: string) => void;
  setCurrentView?: (view: unknown) => void;
  toggleMenu?: (open: boolean) => void;
  /** 매칭완료 확정 후 심부름매칭 탭 유지(부모 탭 전환) */
  onGoToMatchTab?: () => void;
  /** 매칭신청확인·협상·채팅 오버레이 — 탭 스와이프 차단용 */
  onBlockingOverlayChange?: (open: boolean) => void;
};

function withStoredOrigins(
  prev: ReadonlyArray<Record<string, unknown>>,
  mhUpdater: (mh: Record<string, unknown>[]) => Record<string, unknown>[],
): Record<string, unknown>[] {
  const { origins, mh } = splitErrandMatchTabStorage(prev);
  return mergeErrandMatchTabStorage(mhUpdater(mh), origins);
}

/**
 * 서버 MH 목록에 아직 반영되지 않은 「방금 만든」 낙관적 MH(peek)를 병합한다.
 * 서버가 stale(304 우회 후 옛 목록)/빈 응답을 주면 방금 매칭한 행이 사라지는데,
 * peek 에만 있는 행(id 기준)을 뒤에 붙여 등록자·신청자 모두 즉시 보이게 한다.
 */
function mergePeekMhRows(
  serverMh: ReadonlyArray<Record<string, unknown>>,
  peekMh: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  if (!peekMh.length) return serverMh as Record<string, unknown>[];
  const seen = new Set(
    serverMh.map((r) => String(getItemId(r) || '').trim()).filter(Boolean),
  );
  const extra = peekMh.filter((r) => {
    const id = String(getItemId(r) || '').trim();
    return id !== '' && !seen.has(id);
  });
  return extra.length ? [...serverMh, ...extra] : (serverMh as Record<string, unknown>[]);
}

export default function ErrandMatchTab({
  userName,
  userRole,
  authUserId,
  active = true,
  onGoToMatchTab,
  onBlockingOverlayChange,
}: ErrandMatchTabProps) {
  const [items, setItems] = useState<Record<string, unknown>[]>(() => {
    /** 마운트 즉시 peek·pending 전역 캐시만 — 서버 GET 전 빈 화면 방지 */
    try {
      const initialMh = mergeGlobalErrandMhCache();
      return initialMh.length ? mergeErrandMatchTabStorage(initialMh, []) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [completedDetailOrigin, setCompletedDetailOrigin] = useState<Record<string, unknown> | null>(
    null,
  );
  const [completedDetailMatchRow, setCompletedDetailMatchRow] = useState<Record<string, unknown> | null>(
    null,
  );
  const [negotiationJob, setNegotiationJob] = useState<Record<string, unknown> | null>(null);
  const [chatPayload, setChatPayload] = useState<ErrandChatOpenPayload | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const loadRef = useRef<((opts?: { bustLiveCache?: boolean; silent?: boolean }) => void) | null>(null);
  const expireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mhSyncDeferTimerRef = useRef<number | null>(null);

  const aiUi = useSyncExternalStore(
    subscribeErrandAiRuntimeUi,
    getErrandAiUiSnapshot,
    getErrandAiUiServerSnapshot,
  );
  const aiProposalOpen = !!aiUi.proposalJobId;

  const viewer = useMemo(() => {
    const uid = String(authUserId || readCurrentLoginId() || '').trim();
    return { userName, authUserId: uid || undefined, userRole };
  }, [userName, authUserId, userRole]);

  const mhItems = useMemo(
    () => items.filter((row) => (row as { isMatchHistory?: boolean }).isMatchHistory === true),
    [items],
  );

  const hydrateFromGlobalMhCache = useCallback(() => {
    const globalMh = mergeGlobalErrandMhCache();
    setItems((prev) => {
      const { origins, mh } = splitErrandMatchTabStorage(prev);
      const mergedMh = mergePeekMhRows(globalMh, mh);
      return mergeErrandMatchTabStorage(mergedMh, origins);
    });
  }, []);

  const reload = useCallback(async (opts?: { bustLiveCache?: boolean; silent?: boolean }) => {
    if (!active) return;
    const silent = opts?.silent === true || itemsRef.current.length > 0;
    if (!silent) setLoading(true);
    try {
      const bust = opts?.bustLiveCache === true;
      /** bust 새로고침이 peek 캐시를 지우더라도, peek·현재 탭 state 의 MH 를 서버 응답에 병합해 즉시 사라짐 방지 */
      const { mh: localMhRows } = splitErrandMatchTabStorage(itemsRef.current);
      const globalMh = mergeGlobalErrandMhCache(localMhRows);
      const optimisticMh = globalMh;
      const [mhRows, originRows] = await Promise.all([
        fetchErrandMatchHistories({ bustLiveCache: bust }),
        errandRepo.getErrandList({ bustLiveCache: bust }),
      ]);
      const mergedMh = mergePeekMhRows(mhRows, optimisticMh);
      reconcileErrandPendingMatchHistories(mhRows);
      const origins = filterOutDeletedJobs(
        (Array.isArray(originRows) ? originRows : []).filter((row) =>
          isErrandOriginListingRow(row as Record<string, unknown>),
        ) as Record<string, unknown>[],
      ) as Record<string, unknown>[];
      setItems(mergeErrandMatchTabStorage(mergedMh, origins));
    } catch (e) {
      console.error('[ErrandMatchTab] load error', e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [active]);

  loadRef.current = reload;

  const handlePollRefresh = useCallback(
    (opts?: { bustLiveCache?: boolean }) => {
      void reload({ bustLiveCache: opts?.bustLiveCache ?? true, silent: true });
    },
    [reload],
  );

  useEffect(() => {
    return () => {
      if (expireTimerRef.current != null) clearTimeout(expireTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    /** AI ON 이어도 hydrate·서버 reload 유지 — 등록자/신청자 심부름진행 미표시 방지 */
    hydrateFromGlobalMhCache();
    /** 완료 원글 등 서버 데이터는 백그라운드 동기화 — MH 표시는 peek/pending 우선 */
    const deferId = window.setTimeout(
      () => void reload({ bustLiveCache: true, silent: true }),
      400,
    );
    return () => window.clearTimeout(deferId);
  }, [active, hydrateFromGlobalMhCache, reload]);

  /** 탭이 숨겨져 있어도 MH 동기화는 수신 — 수동/AI 배차 직후 진행 목록 누락 방지 */
  useEffect(() => {
    const unsub = subscribeErrandMhSync((detail) => {
      const removeIds = [
        ...(detail.matchHistoryIdsToRemove || []),
        ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
      ].filter(Boolean);
      for (const id of removeIds) markJobDeletedLocally(id);
      if (removeIds.length) {
        removeErrandPendingMatchHistories(removeIds);
        removeErrandMatchHistoryPeekRows(removeIds);
      }
      if (detail.matchHistory && !detail.cancelled) {
        /** 취소 후 재신청 — session 취소 키 해제 후 목록에 다시 표시 */
        unmarkErrandMatchHistoryCancelled(detail.matchHistory as Record<string, unknown>);
        hydrateFromGlobalMhCache();
      }
      if (detail.cancelled && detail.origin) {
        const oid = String(getItemId(detail.origin)).trim();
        if (oid) markErrandAiOriginCoolDown(oid);
      }
      setItems((prev) => {
        const { origins, mh } = splitErrandMatchTabStorage(prev);
        let nextMh = mh.filter((row) => !removeIds.includes(String(getItemId(row))));
        if (detail.matchHistory && !detail.cancelled) {
          const mhRow = { ...detail.matchHistory, isMatchHistory: true } as Record<string, unknown>;
          nextMh = upsertErrandMatchHistoryInList(nextMh, mhRow);
        }
        let nextOrigins = origins;
        if (detail.origin && typeof detail.origin === 'object') {
          const oid = String(getItemId(detail.origin)).trim();
          const inProgress = detail.cancelled
            ? 0
            : oid
              ? errandActivePendingApplicantCount(oid, nextMh as any[])
              : 0;
          const patched = syncErrandOriginListingStatusFromProgressCount(
            detail.origin as Record<string, unknown>,
            inProgress,
          );
          nextOrigins = [
            ...origins.filter((row) => String(getItemId(row)).trim() !== oid),
            patched,
          ];
        }
        return mergeErrandMatchTabStorage(nextMh, nextOrigins);
      });
      if (detail.cancelled) {
        if (mhSyncDeferTimerRef.current != null) {
          window.clearTimeout(mhSyncDeferTimerRef.current);
        }
        mhSyncDeferTimerRef.current = window.setTimeout(() => {
          mhSyncDeferTimerRef.current = null;
          void loadRef.current?.({ bustLiveCache: true, silent: true });
        }, 350);
      } else if (detail.matchHistory && !detail.cancelled) {
        if (mhSyncDeferTimerRef.current != null) {
          window.clearTimeout(mhSyncDeferTimerRef.current);
        }
        mhSyncDeferTimerRef.current = window.setTimeout(() => {
          mhSyncDeferTimerRef.current = null;
          void loadRef.current?.({ bustLiveCache: true, silent: true });
        }, 350);
      }
    });
    return () => {
      unsub();
      if (mhSyncDeferTimerRef.current != null) {
        window.clearTimeout(mhSyncDeferTimerRef.current);
        mhSyncDeferTimerRef.current = null;
      }
    };
  }, [hydrateFromGlobalMhCache]);

  useEffect(() => {
    onBlockingOverlayChange?.(!!detailRow || !!negotiationJob || !!chatPayload);
  }, [detailRow, negotiationJob, chatPayload, onBlockingOverlayChange]);

  useEffect(() => {
    const closeOverlays = () => {
      setDetailRow(null);
      setNegotiationJob(null);
      setChatPayload(null);
      setCompletedDetailOrigin(null);
      setCompletedDetailMatchRow(null);
    };
    window.addEventListener('ilkkun-errand-match-close-overlay', closeOverlays);
    return () => window.removeEventListener('ilkkun-errand-match-close-overlay', closeOverlays);
  }, []);

  /** 매칭탭 active — AI 전용 상세(제안) 열림 시에만 liveSync 중단 */
  useErrandJobsLiveSync({
    pageTitle: ERRAND_MATCH_TAB_PAGE_TITLE,
    enabled: active && !aiProposalOpen,

    onRemoveIds: (ids) => {
      setItems((prev) => filterRowsByRemovedJobIds(prev, ids));
      setDetailRow((cur) => (cur && ids.includes(String(getItemId(cur))) ? null : cur));
      setCompletedDetailOrigin((cur) =>
        cur && ids.includes(String(getItemId(cur))) ? null : cur,
      );
    },
    onRefresh: (opts) => {
      void loadRef.current?.({ bustLiveCache: opts?.bustLiveCache ?? true, silent: true });
    },
  });

  const dateSearch = useErrandMatchTabDateSearch();

  const { handleErrandPosterFinalizeEqualOffer } = useErrandApply({
    setItems: setItems as React.Dispatch<React.SetStateAction<any[]>>,
    setMatchingJob: () => {},
    setErrandListApplyEntrySource: () => {},
    userName: userName || '',
    userRole,
    authUserId,
    toggleMenu: () => {},
    onGoToMatchTab,
  });

  const patchErrandMatchRow = useCallback(
    async (id: string | number, patch: Record<string, unknown>) => {
      const updated = await errandRepo.updateErrandListing({
        id: String(id),
        ...patch,
      } as Parameters<typeof errandRepo.updateErrandListing>[0]);
      const mhRow = { ...updated, isMatchHistory: true } as Record<string, unknown>;
      setItems((prev) =>
        withStoredOrigins(prev, (mh) => upsertErrandMatchHistoryInList(mh, mhRow)),
      );
      setDetailRow((cur) =>
        cur && String(getItemId(cur)) === String(id) ? mhRow : cur,
      );
      setNegotiationJob((cur) =>
        cur && String(getItemId(cur)) === String(id) ? mhRow : cur,
      );
    },
    [],
  );

  const cancelMatchRow = useCallback(
    async (row: Record<string, unknown>, opts?: { closeDetail?: boolean; silent?: boolean }) => {
      const rowId = String(getItemId(row) || '').trim();
      if (rowId) removeErrandPendingMatchHistories([rowId]);
      const payload = buildErrandMatchCancelPayload(row, items);
      /** 취소·30분 만료 시 신청자 예약(hold) 자동 환불 — releaseHold 는 멱등이라 중복 호출 안전 */
      const applyHoldId = String((row as { errandApplyPointHoldId?: string }).errandApplyPointHoldId || '').trim();
      if (applyHoldId) {
        try {
          refundPointHold(applyHoldId);
        } catch {
          /* ignore — 환불 실패는 다음 재조회/서버에서 보정 */
        }
      }
      setItems((prev) => {
        const { origins, mh } = splitErrandMatchTabStorage(prev);
        const nextMh = applyErrandMatchCancelServerOriginToItems(mh, payload);
        const oid = String(payload.originId || '').trim();
        const inProgress = oid
          ? errandActivePendingApplicantCount(oid, nextMh as any[])
          : 0;
        const originPatch = syncErrandOriginListingStatusFromProgressCount(
          { ...payload.originPatch, id: oid },
          inProgress,
        );
        const nextOrigins = oid
          ? [
              ...origins.filter((row) => String(getItemId(row)).trim() !== oid),
              originPatch,
            ]
          : origins;
        return mergeErrandMatchTabStorage(nextMh, nextOrigins);
      });
      markErrandMatchCancelledLocally(row, payload);
      if (opts?.closeDetail) setDetailRow(null);
      setNegotiationJob(null);
      const originForSync = {
        ...payload.originPatch,
        _localUpdatedAt: Date.now(),
      };
      dispatchErrandMhSync({
        cancelled: true,
        matchHistoryId: payload.matchHistoryId,
        /** 실제 MH id 만 — merge key 를 넣으면 재신청 시 삭제 블록에 잔존 */
        matchHistoryIdsToRemove: [payload.matchHistoryId],
        origin: originForSync,
      });
      if (payload.originId) markErrandAiOriginCoolDown(payload.originId);
      try {
        const res = await syncErrandMatchCancelToServer(payload);
        if (res?.origin) {
          setItems((prev) =>
            withStoredOrigins(prev, (mh) =>
              applyErrandMatchCancelServerOriginToItems(mh, payload, res.origin),
            ),
          );
        }
      } catch (e) {
        console.warn('[ErrandMatchTab] cancel failed', e);
        /** 30분 만료 자동취소는 등록자·신청자 양쪽 클라이언트에서 동시에 발생할 수 있어
         *  두 번째 요청이 실패해도 알림을 띄우지 않는다(수동 취소만 사용자에게 알림). */
        if (!opts?.silent) {
          showAppAlert(
            e instanceof Error && e.message.trim()
              ? e.message.trim()
              : '매칭 취소에 실패했습니다. 잠시 후 다시 시도해 주세요.',
          );
          /** 수동 취소 실패 시에만 재조회 — silent(만료) 재조회는 낙관적 제거를 되살림 */
          void reload({ bustLiveCache: true, silent: true });
        }
      }
    },
    [items, reload],
  );

  /**
   * 카운트 00:00 — 서버 만료 틱이 MH를 정리한다. 클라이언트는 재조회만.
   */
  const handleMatchExpire = useCallback(
    (_row?: Record<string, unknown>) => {
      if (expireTimerRef.current != null) return;
      expireTimerRef.current = setTimeout(() => {
        expireTimerRef.current = null;
        void reload({ bustLiveCache: true, silent: true });
      }, 800);
    },
    [reload],
  );

  const inProgressBase = useMemo(() => {
    return items.filter((item) => {
      if ((item as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
      if (isErrandMatchFullyComplete(item)) return false;
      return filterErrandMatchTabVisibleRow(item, { items, viewer });
    });
  }, [items, viewer]);

  const handleCancelMatch = useCallback(async () => {
    if (!detailRow) return;
    await cancelMatchRow(detailRow, { closeDetail: true });
  }, [detailRow, cancelMatchRow]);

  const handleOpenNegotiation = useCallback((row: Record<string, unknown>) => {
    setDetailRow(null);
    setNegotiationJob(row);
  }, []);

  const inProgressItems = useMemo(() => {
    return inProgressBase.filter((item) =>
      errandMatchTabPassesDateFilter(
        item,
        dateSearch.appliedStartDate,
        dateSearch.appliedEndDate,
      ),
    );
  }, [inProgressBase, dateSearch.appliedStartDate, dateSearch.appliedEndDate]);

  const completedOrigins = useMemo(() => {
    return items
      .filter((row) => isErrandOriginListingRow(row))
      .filter((origin) =>
        filterErrandCompletedOriginVisibleRow(origin, { mhItems, viewer }),
      )
      .filter((origin) =>
        errandMatchTabPassesDateFilter(
          origin,
          dateSearch.appliedStartDate,
          dateSearch.appliedEndDate,
        ),
      );
  }, [items, mhItems, viewer, dateSearch.appliedStartDate, dateSearch.appliedEndDate]);

  const handleOpenCompletedDetail = useCallback(
    (origin: Record<string, unknown>) => {
      setCompletedDetailOrigin(origin);
      setCompletedDetailMatchRow(findCompletedMatchRowForOrigin(origin, mhItems));
    },
    [mhItems],
  );

  const handleOpenMatchChat = useCallback(() => {
    if (!detailRow) return;
    const p = buildErrandChatOpenPayload({
      matchRow: detailRow,
      originRow: null,
      allItems: items,
      userName: userName || '',
      authUserId,
      userRole: userRole ? String(userRole) : undefined,
    });
    if (p) setChatPayload(p);
  }, [detailRow, items, userName, authUserId, userRole]);

  const listEmpty =
    !loading && inProgressItems.length === 0 && completedOrigins.length === 0;

  if (!active) return null;

  return (
    <div className="min-w-0 max-w-full px-3 pb-24">
      <ErrandMatchTabDateFilter
        startDate={dateSearch.draftStartDate}
        endDate={dateSearch.draftEndDate}
        onStartDateChange={dateSearch.setDraftStartDate}
        onEndDateChange={dateSearch.setDraftEndDate}
        onSearch={dateSearch.applySearch}
        pageAccent={ERRAND_PAGE_ACCENT}
      />
      {loading && listEmpty ? (
        <div className="flex items-center justify-center py-20">
          <span className="text-sm text-white/60">로딩 중...</span>
        </div>
      ) : listEmpty ? (
        <div className="py-16 text-center">
          <p className="text-sm text-white/40">
            {items.length === 0
              ? '진행·완료된 심부름 매칭이 없습니다'
              : '조건에 맞는 내역이 없습니다'}
          </p>
        </div>
      ) : (
        <div className={`space-y-3 pt-1 ${detailRow || negotiationJob || chatPayload ? 'pointer-events-none' : ''}`}>
          {inProgressItems.map((item, index) => (
            <ErrandMatchHistoryListRow
              key={String(getItemId(item) || index)}
              item={item}
              items={items}
              userName={userName}
              authUserId={authUserId}
              onClick={() => setDetailRow(item)}
              onMatchExpire={() => handleMatchExpire(item)}
            />
          ))}
          {completedOrigins.length > 0 ? (
            <div className={inProgressItems.length > 0 ? 'pt-2' : ''}>
              <p className="mb-2 px-0.5 text-[11px] font-bold tracking-wide text-teal-300/90">
                매칭완료
              </p>
              {completedOrigins.map((origin, index) => (
                <ErrandCompletedListRow
                  key={String(getItemId(origin) || `done-${index}`)}
                  origin={origin}
                  onClick={() => handleOpenCompletedDetail(origin)}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}

      <Suspense fallback={null}>
        <ErrandMatchHistoryDetailModal
          isOpen={!!detailRow}
          onClose={() => setDetailRow(null)}
          matchRow={detailRow}
          originRow={null}
          allItems={items}
          inProgressItems={inProgressItems}
          userName={userName || ''}
          authUserId={authUserId}
          onPollRefresh={handlePollRefresh}
          onOpenMatchChat={handleOpenMatchChat}
          onOpenErrandNegotiation={handleOpenNegotiation}
          onCancelMatch={() => void handleCancelMatch()}
          onMatchExpire={handleMatchExpire}
        />
      </Suspense>

      <Suspense fallback={null}>
        <ErrandCompletedDetailModal
          isOpen={!!completedDetailOrigin}
          origin={completedDetailOrigin}
          matchRow={completedDetailMatchRow}
          onClose={() => {
            setCompletedDetailOrigin(null);
            setCompletedDetailMatchRow(null);
          }}
        />
      </Suspense>

      <Suspense fallback={null}>
        <ErrandMatchingModal
          isOpen={!!negotiationJob}
          onClose={() => setNegotiationJob(null)}
          targetJob={negotiationJob}
          originListing={
            negotiationJob
              ? items.find(
                  (row) =>
                    String(getItemId(row) || '').trim() ===
                    String((negotiationJob as { matchOriginId?: string }).matchOriginId || '').trim(),
                ) || null
              : null
          }
          authUserId={authUserId}
          listPageTitle={ERRAND_MATCH_TAB_PAGE_TITLE}
          userName={userName || ''}
          onPatchJob={(id, patch) => patchErrandMatchRow(id, patch)}
          onErrandPosterFinalizeEqualOffer={(mhJob) =>
            void handleErrandPosterFinalizeEqualOffer(mhJob)
          }
        />
      </Suspense>

      {chatPayload ? (
        <Suspense fallback={null}>
          <ErrandChatShell
            payload={chatPayload}
            onBack={() => setChatPayload(null)}
            variant="overlay"
          />
        </Suspense>
      ) : null}
    </div>
  );
}
