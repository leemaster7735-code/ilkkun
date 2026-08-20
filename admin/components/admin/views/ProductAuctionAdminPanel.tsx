import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Gavel, CheckCircle, Loader2, RefreshCw, Calendar } from 'lucide-react';
import {
  fetchProductAuctionMonitorAdmin,
  isMonitorPostingsAdminApiEnabled,
} from '../../../services/admin/monitorPostingsAdminApi';
import { fetchAuctionList } from '../../../services/repositories/adminMenuJobsApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import {
  auctionEndOfDayMs,
  completionDayKeyKst,
  completionTimestampMs,
  getAuctionListingEndIso,
  partitionAuctionMonitorRows,
  todayKeyKst,
} from '../../../utils/productAuctionAdmin';
import TacticalHudPanel from '../components/TacticalHudPanel';
import ProductAuctionTacticalRows from '../components/ProductAuctionTacticalRows';
import ProductAuctionDetailModal from '../modals/ProductAuctionDetailModal';
import TacHudLiveRecruitingMark from '../components/TacHudLiveRecruitingMark';
import TacticalHudPagination from '../components/TacticalHudPagination';
import { TACTICAL_HUD_LIST_PAGE_SIZE, TACTICAL_HUD_PANEL_FRAME_CLASS } from '../constants/tacticalHudListSettings';

export type ProductAuctionAdminPanelMode = 'progress' | 'completed' | 'all';

export interface ProductAuctionAdminPanelProps {
  /**
   * - 'progress': 실시간 판매 진행 패널만 풀폭 (사이드바: 상품판매등록)
   * - 'completed': 실시간 판매 완료 패널만 풀폭 (사이드바: 상품판매완료)
   * - 'all'(기본): 기존처럼 진행/완료 2열 동시 표시
   */
  mode?: ProductAuctionAdminPanelMode;
}

export default function ProductAuctionAdminPanel({ mode = 'all' }: ProductAuctionAdminPanelProps = {}) {
  const apiOk = isMonitorPostingsAdminApiEnabled();
  const showLive = mode !== 'completed';
  const showCompleted = mode !== 'progress';
  const isSinglePanel = mode === 'progress' || mode === 'completed';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState(todayKeyKst);
  const [dateTo, setDateTo] = useState(todayKeyKst);
  const [liveListPage, setLiveListPage] = useState(1);
  const [completedListPage, setCompletedListPage] = useState(1);
  const [auctionDetail, setAuctionDetail] = useState<{
    row: Record<string, unknown>;
    context: 'live' | 'completed';
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async () => {
    if (!apiOk) {
      setError('관리자 API가 설정되지 않았습니다.');
      setRawRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { postings, seekers, serverTime: st } = await fetchProductAuctionMonitorAdmin();
      setServerTime(st);
      let merged: Record<string, unknown>[] = [...postings, ...seekers];
      if (merged.length === 0) {
        merged = (await fetchAuctionList()) as Record<string, unknown>[];
      }
      setRawRows(merged);
    } catch (e) {
      setError(e instanceof Error ? e.message : '상품판매 데이터를 불러오지 못했습니다.');
      setRawRows([]);
    } finally {
      setLoading(false);
    }
  }, [apiOk]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!apiOk) return;
    const id = window.setInterval(() => void load(), ADMIN_API_POLL_MS);
    return () => clearInterval(id);
  }, [apiOk, load]);

  const { live, completed } = useMemo(
    () => partitionAuctionMonitorRows(rawRows, nowMs),
    [rawRows, nowMs],
  );

  const liveSorted = useMemo(() => {
    return [...live].sort((a, b) => {
      const ea = getAuctionListingEndIso(a);
      const eb = getAuctionListingEndIso(b);
      const ma = ea ? auctionEndOfDayMs(ea) : Infinity;
      const mb = eb ? auctionEndOfDayMs(eb) : Infinity;
      return ma - mb;
    });
  }, [live]);

  const completedFiltered = useMemo(() => {
    const from = dateFrom.trim();
    const to = dateTo.trim();
    const rows = [...completed].sort(
      (a, b) => completionTimestampMs(b, nowMs) - completionTimestampMs(a, nowMs),
    );
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return rows;
    return rows.filter((row) => {
      const day = completionDayKeyKst(row, nowMs);
      if (!day) return false;
      return day >= from && day <= to;
    });
  }, [completed, dateFrom, dateTo, nowMs]);

  const liveTotalPages = Math.max(1, Math.ceil(liveSorted.length / TACTICAL_HUD_LIST_PAGE_SIZE));
  const completedTotalPages = Math.max(1, Math.ceil(completedFiltered.length / TACTICAL_HUD_LIST_PAGE_SIZE));

  useEffect(() => {
    setLiveListPage((p) => Math.min(p, liveTotalPages));
  }, [liveTotalPages]);

  useEffect(() => {
    setCompletedListPage((p) => Math.min(p, completedTotalPages));
  }, [completedTotalPages]);

  useEffect(() => {
    setCompletedListPage(1);
  }, [dateFrom, dateTo]);

  const paginatedLiveSorted = useMemo(() => {
    const p = Math.min(Math.max(1, liveListPage), liveTotalPages);
    const start = (p - 1) * TACTICAL_HUD_LIST_PAGE_SIZE;
    return liveSorted.slice(start, start + TACTICAL_HUD_LIST_PAGE_SIZE);
  }, [liveSorted, liveListPage, liveTotalPages]);

  const paginatedCompletedFiltered = useMemo(() => {
    const p = Math.min(Math.max(1, completedListPage), completedTotalPages);
    const start = (p - 1) * TACTICAL_HUD_LIST_PAGE_SIZE;
    return completedFiltered.slice(start, start + TACTICAL_HUD_LIST_PAGE_SIZE);
  }, [completedFiltered, completedListPage, completedTotalPages]);

  const headerDescription = (() => {
    if (mode === 'progress') {
      return (
        <>
          <span className="font-semibold text-amber-200/90">상품판매등록</span> 페이지입니다. 행을 누르면 실시간매칭
          상세와 같은 2열 모달이 열립니다.
        </>
      );
    }
    if (mode === 'completed') {
      return (
        <>
          <span className="font-semibold text-emerald-200/90">상품판매완료</span> 이력입니다. 우측 상단의 날짜 범위로
          완료 시점을 필터링해 정산·통계 자료로 활용하세요.
        </>
      );
    }
    return (
      <>
        <span className="font-semibold text-amber-200/90">상품판매</span>는 실시간매칭과 같은{' '}
        <span className="text-cyan-200/90">전술 HUD 2열</span>·양방향 화살표 행으로 표시합니다. 진행 건은 좌측, 완료 건은
        우측이며 행을 누르면 실시간매칭 상세와 같은 2열 모달이 열립니다.
      </>
    );
  })();

  const rootClassName =
    mode === 'completed'
      ? 'admin-page admin-product_auction_completed'
      : 'admin-page admin-product_auction';

  return (
    <div className={`${rootClassName} flex flex-col gap-6 animate-[fadeIn_0.5s_ease-out]`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900/40 px-4 py-3 text-xs text-white/55">
          {headerDescription}{' '}
          {apiOk ? (
            <span className="text-emerald-200/80">
              (API 연동 · 약 {ADMIN_API_POLL_MS / 1000}초마다 갱신
              {serverTime ? ` · 서버 ${serverTime}` : ''})
            </span>
          ) : (
            <span className="text-amber-200/70">(API 미설정)</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || !apiOk}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white/85 hover:bg-white/10 disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
          새로고침
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-3 text-sm text-rose-100">{error}</div>
      ) : null}

      <div
        className={`grid items-stretch gap-8 ${
          isSinglePanel ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
        }`}
      >
        {showLive ? (
          <TacticalHudPanel
            variant="worker"
            title={
              <>
                <span className="whitespace-nowrap">상품판매등록</span>
                <span className="inline-flex max-w-full items-center rounded-md border border-cyan-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-cyan-100/95 sm:text-[11px]">
                  {liveSorted.length}건
                </span>
              </>
            }
            titleIcon={<Gavel size={22} strokeWidth={2.2} />}
            badge={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <TacHudLiveRecruitingMark className="shrink-0" />
              </div>
            }
            className={TACTICAL_HUD_PANEL_FRAME_CLASS}
            footer={
              <TacticalHudPagination
                accent="cyan"
                page={liveListPage}
                totalPages={liveTotalPages}
                totalItems={liveSorted.length}
                onPrev={() => setLiveListPage((p) => Math.max(1, p - 1))}
                onNext={() => setLiveListPage((p) => Math.min(liveTotalPages, p + 1))}
              />
            }
          >
            <ProductAuctionTacticalRows
              variant="live"
              rows={paginatedLiveSorted}
              nowMs={nowMs}
              onSelectRow={(row) => setAuctionDetail({ row, context: 'live' })}
            />
          </TacticalHudPanel>
        ) : null}

        {showCompleted ? (
          <TacticalHudPanel
            variant="employer"
            title={
              <>
                <span className="whitespace-nowrap">상품판매완료</span>
                <span className="inline-flex max-w-full items-center rounded-md border border-emerald-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-emerald-100/95 sm:text-[11px]">
                  {completedFiltered.length}건
                </span>
              </>
            }
            titleIcon={<CheckCircle size={22} strokeWidth={2.2} />}
            badge={
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                  <Calendar size={14} className="shrink-0 text-white/45" aria-hidden />
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
                    aria-label="완료일 시작"
                  />
                  <span className="text-white/40">~</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
                    aria-label="완료일 종료"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const t = todayKeyKst();
                    setDateFrom(t);
                    setDateTo(t);
                  }}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-black text-emerald-100 hover:bg-emerald-500/25 sm:text-[11px]"
                >
                  오늘
                </button>
                <TacHudLiveRecruitingMark className="shrink-0" />
              </div>
            }
            className={TACTICAL_HUD_PANEL_FRAME_CLASS}
            footer={
              <TacticalHudPagination
                accent="emerald"
                page={completedListPage}
                totalPages={completedTotalPages}
                totalItems={completedFiltered.length}
                onPrev={() => setCompletedListPage((p) => Math.max(1, p - 1))}
                onNext={() => setCompletedListPage((p) => Math.min(completedTotalPages, p + 1))}
              />
            }
          >
            <ProductAuctionTacticalRows
              variant="completed"
              rows={paginatedCompletedFiltered}
              nowMs={nowMs}
              onSelectRow={(row) => setAuctionDetail({ row, context: 'completed' })}
            />
          </TacticalHudPanel>
        ) : null}
      </div>

      {auctionDetail ? (
        <ProductAuctionDetailModal
          row={auctionDetail.row}
          context={auctionDetail.context}
          nowMs={nowMs}
          onClose={() => setAuctionDetail(null)}
        />
      ) : null}
    </div>
  );
}
