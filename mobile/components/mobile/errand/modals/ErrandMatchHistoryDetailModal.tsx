/**
 * 심부름 매칭내역 — 매칭신청확인 전용 (RecruitMatchHistoryDetailModal 과 분리).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, MapPin, MessageSquare, X } from 'lucide-react';
import { subscribeErrandMhSync } from '../../../../services/errand/errandMatchMhSync';
import { getMobileMatchHistoryDetailPollMs } from '../../../../constants/mobileTiming';
import { isRealtimePushEnabled } from '../../../../services/api/apiConfig';
import { isRealtimeSseConnected } from '../../../../services/realtime/realtimeConnection';
import { useVisibilityAwareInterval } from '../../../../hooks/useVisibilityAwareInterval';
import {
  getErrandDepartureLineForMap,
  getErrandDestinationLineForMap,
  mergeErrandOriginIntoMatchRow,
} from '../../../../services/errand/errandListingDisplay';
import {
  isErrandMatchHistoryApplicant,
  isErrandMatchHistoryOriginOwner,
  resolveOriginListingForErrand,
} from '../../../../services/errand/errandMatchHelpers';
import {
  errandMatchProgressLabel,
  isErrandMatchCancelDisabled,
  isErrandMatchFullyComplete,
  resolveErrandMatchProgressStep,
} from '../../../../services/errand/errandMatchProgressStatus';
import { showAppConfirm } from '../../../../services/ui/appAlertStore';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../../constants/mapUi';
import { nativeErrandMapForceResetPresentation } from '../../../../services/map/nativeErrandMapBridge';
import ErrandProgressMultiRouteMap from '../../../common/map/ErrandProgressMultiRouteMap';
import ErrandDetailTitleBar from '../ui/ErrandDetailTitleBar';
import { getItemId } from '../../utils/itemHelpers';
import ErrandListingCard from '../ui/ErrandListingCard';
import ErrandNegotiationCountdown from '../ui/ErrandNegotiationCountdown';
import { ERRAND_MATCH_HISTORY_CARD_SHELL, ERRAND_PAGE_CONTENT_SLOT } from '../theme/errandPageTheme';
import { MobileListingDetailFooterDock } from '../../common/MobileListingDetailFooterDock';
import { MOBILE_BOTTOM_ACTION_GRID, MOBILE_GLASS_BTN, MOBILE_GLASS_BTN_AMBER, MOBILE_GLASS_BTN_COL, MOBILE_GLASS_BTN_EMERALD, MOBILE_GLASS_BTN_ROSE_COL } from '../../constants/mobileContentLayout';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { ERRAND_PROGRESS_ROUTE_PAIR_COLORS } from '../../../../services/map/mapService';
import { getIlkkunPortalRoot } from '../../common/ilkkunPortalRoot';

export type ErrandMatchHistoryDetailModalProps = {
  isOpen: boolean;
  matchRow: Record<string, unknown> | null;
  originRow?: Record<string, unknown> | null;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  /**
   * 심부름진행 탭의 「진행 중」 목록 전체.
   * 2건 이상이면 지도에 출발·도착을 건별 페어 색상으로 모두 표시합니다.
   */
  inProgressItems?: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  onClose: () => void;
  onCancelMatch?: () => void;
  onPollRefresh?: (opts?: { bustLiveCache?: boolean }) => void;
  onOpenMatchChat?: () => void;
  onOpenErrandNegotiation?: (row: Record<string, unknown>) => void;
  /** 30분 협상 만료 — 진행 MH 자동취소 */
  onMatchExpire?: (row: Record<string, unknown>) => void;
};

const ErrandMatchHistoryDetailModal: React.FC<ErrandMatchHistoryDetailModalProps> = ({
  isOpen,
  matchRow,
  originRow,
  allItems = [],
  inProgressItems,
  userName,
  authUserId,
  onClose,
  onCancelMatch,
  onPollRefresh,
  onOpenMatchChat,
  onOpenErrandNegotiation,
  onMatchExpire,
}) => {
  const [localSyncPatch, setLocalSyncPatch] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    /** AI Native Map underlay 잔류 시 WebView 투명·터치 이상 방지 */
    void nativeErrandMapForceResetPresentation();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) setLocalSyncPatch(null);
  }, [isOpen]);

  const onPollRefreshRef = useRef(onPollRefresh);
  onPollRefreshRef.current = onPollRefresh;

  useEffect(() => {
    if (!isOpen) return;
    if (!onPollRefreshRef.current) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      const hardBust = !(isRealtimePushEnabled() && isRealtimeSseConnected());
      onPollRefreshRef.current?.({ bustLiveCache: hardBust });
    };
    tick();
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    /** onPollRefresh 는 ref 로만 읽음 — 인라인 콜백이 deps 에 있으면 매 렌더 API 폭풍 */
  }, [isOpen]);

  useVisibilityAwareInterval(
    () => {
      if (document.visibilityState !== 'visible') return;
      const hardBust = !(isRealtimePushEnabled() && isRealtimeSseConnected());
      onPollRefreshRef.current?.({ bustLiveCache: hardBust });
    },
    getMobileMatchHistoryDetailPollMs(),
    isOpen && !!onPollRefresh,
  );

  useEffect(() => {
    if (!isOpen || !matchRow) return;
    const mid = String(getItemId(matchRow));
    return subscribeErrandMhSync((detail) => {
      const evtId = String(detail.matchHistoryId || (detail.matchHistory as any)?.id || '').trim();
      if (!evtId || evtId !== mid) return;
      if (detail.cancelled) {
        setLocalSyncPatch(null);
        onClose();
        return;
      }
      if (detail.matchHistory && typeof detail.matchHistory === 'object') {
        setLocalSyncPatch((prev) => ({ ...(prev || {}), ...detail.matchHistory }));
      }
    });
  }, [isOpen, matchRow, onClose]);

  const effectiveMatchRow = useMemo(() => {
    if (!matchRow) return null;
    return { ...matchRow, ...(localSyncPatch || {}) };
  }, [matchRow, localSyncPatch]);

  const viewer = useMemo(() => ({ userName, authUserId }), [userName, authUserId]);

  const origin = useMemo(() => {
    if (originRow) return originRow as Record<string, unknown>;
    if (!effectiveMatchRow) return null;
    const oid = String((effectiveMatchRow as { matchOriginId?: string }).matchOriginId || '').trim();
    return resolveOriginListingForErrand(allItems, oid, effectiveMatchRow);
  }, [originRow, effectiveMatchRow, allItems]);

  const isOwner = useMemo(() => {
    if (!effectiveMatchRow) return false;
    return isErrandMatchHistoryOriginOwner(effectiveMatchRow, allItems, viewer);
  }, [effectiveMatchRow, allItems, viewer]);

  const isApplicant = useMemo(() => {
    if (!effectiveMatchRow) return false;
    return isErrandMatchHistoryApplicant(effectiveMatchRow, viewer);
  }, [effectiveMatchRow, viewer]);

  const errandHeaderItem = useMemo(() => {
    if (!effectiveMatchRow) return null;
    return origin ? mergeErrandOriginIntoMatchRow(effectiveMatchRow, origin) : effectiveMatchRow;
  }, [effectiveMatchRow, origin]);

  /**
   * 진행 중 N건 → 지도에 N개 경로.
   * inProgressItems 가 없으면 현재 클릭한 1건만.
   * 클릭 건을 맨 앞으로 둬 범례·색상과 카드가 맞도록 한다.
   */
  const mapRoutes = useMemo(() => {
    if (!effectiveMatchRow || !errandHeaderItem) return [];
    const clickedId = String(getItemId(effectiveMatchRow) || '').trim();
    const pool =
      Array.isArray(inProgressItems) && inProgressItems.length > 0
        ? [...inProgressItems]
        : [effectiveMatchRow];

    const ordered: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const push = (row: Record<string, unknown>) => {
      const id = String(getItemId(row) || '').trim();
      if (!id || seen.has(id)) return;
      seen.add(id);
      ordered.push(row);
    };
    if (clickedId) {
      const hit = pool.find((r) => String(getItemId(r) || '').trim() === clickedId);
      if (hit) push(hit);
      else push(effectiveMatchRow);
    }
    for (const r of pool) push(r);

    return ordered.map((row) => {
      const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
      const rowOrigin = resolveOriginListingForErrand(allItems, oid, row);
      const merged = rowOrigin ? mergeErrandOriginIntoMatchRow(row, rowOrigin) : row;
      return {
        id: String(getItemId(row) || `route-${oid || ordered.indexOf(row)}`),
        departureLine: getErrandDepartureLineForMap(merged, rowOrigin),
        destinationLine: getErrandDestinationLineForMap(merged, rowOrigin),
        job: merged as Record<string, unknown>,
      };
    });
  }, [effectiveMatchRow, errandHeaderItem, inProgressItems, allItems]);

  const progressStatus = useMemo(
    () => resolveErrandMatchProgressStep(effectiveMatchRow),
    [effectiveMatchRow],
  );

  const onMatchExpireRef = useRef(onMatchExpire);
  onMatchExpireRef.current = onMatchExpire;

  const handleNegotiationExpire = useCallback(() => {
    if (!effectiveMatchRow) return;
    onMatchExpireRef.current?.(effectiveMatchRow);
  }, [effectiveMatchRow]);

  if (!isOpen || !effectiveMatchRow || !errandHeaderItem) return null;

  const rowForUi = effectiveMatchRow;
  const progressAllComplete = isErrandMatchFullyComplete(rowForUi);
  const matchCancelDisabled = isErrandMatchCancelDisabled(rowForUi);
  const errandDeadlineMs = Number((rowForUi as { errandDeadlineAt?: number }).errandDeadlineAt || 0) || 0;
  const showNegotiationCountdown =
    errandDeadlineMs > 0 &&
    !progressAllComplete &&
    (progressStatus === '확정대기' || progressStatus === '매칭중' || progressStatus === '일정협의중');

  const canOpenNegotiation =
    !progressAllComplete &&
    progressStatus !== '매칭완료' &&
    typeof onOpenErrandNegotiation === 'function';

  const progressLabel = errandMatchProgressLabel(rowForUi);
  const roleLabel = isOwner ? '등록자' : isApplicant ? '신청자' : '참여자';

  const portalRoot = typeof document !== 'undefined' ? getIlkkunPortalRoot() : null;
  if (!portalRoot) return null;

  return createPortal(
    <div
      className="absolute inset-0 z-[120] flex h-full max-h-full min-h-0 w-full max-w-full flex-col overflow-hidden bg-[#020617] animate-[slideInRight_0.28s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={`${ERRAND_CATEGORY_CANONICAL} 매칭신청확인`}
    >
      <div className="shrink-0">
        <ErrandDetailTitleBar title="매칭신청확인" onBack={onClose} />
      </div>

      <div className="flex w-full max-w-full min-h-0 flex-1 flex-col overflow-hidden bg-[#020617]">
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain touch-pan-y bg-[#020617] [-webkit-overflow-scrolling:touch]"
        >
          <div className={`${ERRAND_PAGE_CONTENT_SLOT} shrink-0 space-y-3 pt-4`}>
            <div className="w-full max-w-full min-w-0">
              <ErrandListingCard
                item={errandHeaderItem}
                glyphOverlay={
                  showNegotiationCountdown ? (
                    <ErrandNegotiationCountdown
                      deadlineMs={errandDeadlineMs}
                      onExpire={handleNegotiationExpire}
                    />
                  ) : undefined
                }
              />
            </div>
          </div>

          <div className={`${ERRAND_PAGE_CONTENT_SLOT} shrink-0 pb-3`}>
            <div
              className={`${ERRAND_MATCH_HISTORY_CARD_SHELL} ilkkun-map-frame min-w-0 overflow-hidden bg-slate-900/60`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/80 px-3 py-2 text-[10px] font-black tracking-wide text-amber-300/85">
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} />
                  {mapRoutes.length > 1
                    ? `진행 ${mapRoutes.length}건 · 출발↔도착(색상 페어)`
                    : '출발 → 도착'}
                </span>
                {mapRoutes.length > 1 ? (
                  <span className="flex items-center gap-1">
                    {mapRoutes.slice(0, 4).map((_, i) => (
                      <span
                        key={i}
                        className="inline-block h-2 w-2 rounded-full"
                        style={{
                          background:
                            ERRAND_PROGRESS_ROUTE_PAIR_COLORS[
                              i % ERRAND_PROGRESS_ROUTE_PAIR_COLORS.length
                            ],
                        }}
                      />
                    ))}
                  </span>
                ) : null}
              </div>
              <div className="ilkkun-double-frame-inner p-2">
                <ErrandProgressMultiRouteMap
                  routes={mapRoutes}
                  height={ILKKUN_MAP_SLOT_HEIGHT}
                  embedded={false}
                  mapInteractive
                  enableUserGps={false}
                  className="relative isolate w-full min-h-[280px] min-w-0 rounded-lg overflow-hidden"
                />
              </div>
            </div>
          </div>

          <div className={`${ERRAND_PAGE_CONTENT_SLOT} space-y-3 pb-3`}>
            <div className="relative w-full min-w-0 rounded-lg border border-amber-500/20 bg-amber-950/20 px-3 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/80">
                  진행 상태
                </span>
                <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-black text-amber-100">
                  {progressLabel}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-white/65">
                {roleLabel} 화면 · {ERRAND_CATEGORY_CANONICAL} 금액 협상은 「매칭 협상」에서 진행합니다.
              </p>
              {progressAllComplete ? (
                <p className="mt-1 text-[11px] font-semibold text-emerald-300/90">
                  매칭이 완료되었습니다.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <MobileListingDetailFooterDock>
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
            <button
              type="button"
              onClick={() => onOpenMatchChat?.()}
              disabled={!onOpenMatchChat}
              className={`${MOBILE_GLASS_BTN_EMERALD} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <MessageSquare size={18} strokeWidth={2} />
              <span>메세지</span>
            </button>

            {canOpenNegotiation ? (
              <button
                type="button"
                onClick={() => onOpenErrandNegotiation?.(rowForUi)}
                className={MOBILE_GLASS_BTN_AMBER}
              >
                매칭 협상
              </button>
            ) : (
              <button
                type="button"
                disabled
                className={`${MOBILE_GLASS_BTN} cursor-not-allowed border-white/12 bg-white/[0.02] text-white/35`}
              >
                {progressAllComplete ? '매칭완료' : '협상 대기'}
              </button>
            )}
          </div>

          <div className={`${MOBILE_BOTTOM_ACTION_GRID} ${onCancelMatch ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {onCancelMatch ? (
              <button
                type="button"
                disabled={matchCancelDisabled}
                title={matchCancelDisabled ? '매칭확정·완료 건은 취소할 수 없습니다' : undefined}
                onClick={() => {
                  if (matchCancelDisabled) return;
                  showAppConfirm(
                    '매칭 신청을 취소할까요?\n취소하면 신청이 철회되고 매칭내역에서 제거됩니다.',
                    { onYes: () => onCancelMatch() },
                  );
                }}
                className={`${MOBILE_GLASS_BTN_ROSE_COL} disabled:cursor-not-allowed disabled:border-white/12 disabled:bg-white/[0.02] disabled:text-white/30`}
              >
                <Ban size={16} strokeWidth={2.2} />
                <span>매칭취소</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className={MOBILE_GLASS_BTN_COL}
            >
              <X size={16} strokeWidth={2.2} />
              <span>닫기</span>
            </button>
          </div>
        </MobileListingDetailFooterDock>
      </div>
    </div>,
    portalRoot,
  );
};

export default ErrandMatchHistoryDetailModal;
