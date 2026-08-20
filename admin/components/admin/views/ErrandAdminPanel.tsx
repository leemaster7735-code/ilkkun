import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HandHelping, CheckCircle, CircleOff, Loader2, RefreshCw, Calendar } from 'lucide-react';
import { fetchErrandMonitorAdmin, isMonitorPostingsAdminApiEnabled } from '../../../services/admin/monitorPostingsAdminApi';
import { fetchErrandList } from '../../../services/repositories/adminMenuJobsApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import {
  groupErrandMatchHistoryByOrigin,
  errandApplyCountFromOrigin,
  errandCompletionDayKeyKst,
  errandCompletionTimestampMs,
  errandListingDeadlineDayKeyKst,
  resolveErrandListingDeadlineAtMs,
  partitionErrandMonitorRows,
} from '../../../utils/errandAdmin';
import { todayKeyKst } from '../../../utils/productAuctionAdmin';
import TacticalHudPanel from '../components/TacticalHudPanel';
import ErrandTacticalRows from '../components/ErrandTacticalRows';
import ErrandDetailModal from '../modals/ErrandDetailModal';
import TacHudLiveRecruitingMark from '../components/TacHudLiveRecruitingMark';
import TacticalHudPagination from '../components/TacticalHudPagination';
import ErrandAiDispatchSettingsCard from './ErrandAiDispatchSettingsCard';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { TACTICAL_HUD_LIST_PAGE_SIZE, TACTICAL_HUD_PANEL_FRAME_CLASS } from '../constants/tacticalHudListSettings';
import { deleteAdminJob, patchAdminJob } from '../../../services/admin/adminJobsAdminApi';
import type { AdminGrade } from '../../../types';

/** 심부름 패널: 지원·협상 변화를 빠르게 반영(전용 API는 no-store). */
const ERRAND_ADMIN_POLL_MS = Math.min(3000, ADMIN_API_POLL_MS);

export type ErrandAdminPanelMode = 'progress' | 'completed' | 'unfilled' | 'all';

export interface ErrandAdminPanelProps {
  /**
   * - 'progress': 심부름 진행 패널만 풀폭으로 표시 (사이드바: 심부름진행정보)
   * - 'completed': 심부름 완료 패널만 풀폭으로 표시 (사이드바: 심부름완료정보)
   * - 'unfilled': 심부름미체결 패널만 풀폭 (마감일 경과·미매칭)
   * - 'all'(기본): 기존처럼 진행/완료 2열 동시 표시
   */
  mode?: ErrandAdminPanelMode;
  adminGrade?: AdminGrade | null;
}

export default function ErrandAdminPanel({ mode = 'all', adminGrade = null }: ErrandAdminPanelProps = {}) {
  const apiOk = isMonitorPostingsAdminApiEnabled();
  const showLive = mode === 'progress' || mode === 'all';
  const showCompleted = mode === 'completed' || mode === 'all';
  const showUnfilled = mode === 'unfilled';
  const isSinglePanel = mode === 'progress' || mode === 'completed' || mode === 'unfilled';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState(todayKeyKst);
  const [dateTo, setDateTo] = useState(todayKeyKst);
  const [liveListPage, setLiveListPage] = useState(1);
  const [completedListPage, setCompletedListPage] = useState(1);
  const [unfilledListPage, setUnfilledListPage] = useState(1);
  const [detail, setDetail] = useState<{
    origin: Record<string, unknown>;
    context: 'live' | 'completed';
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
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
      const { postings, seekers, serverTime: st } = await fetchErrandMonitorAdmin();
      setServerTime(st);
      let merged: Record<string, unknown>[] = [...postings, ...seekers];
      if (merged.length === 0) {
        merged = (await fetchErrandList()) as Record<string, unknown>[];
      }
      setRawRows(merged);
    } catch (e) {
      setError(e instanceof Error ? e.message : `${ERRAND_CATEGORY_CANONICAL} 데이터를 불러오지 못했습니다.`);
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
    const id = window.setInterval(() => void load(), ERRAND_ADMIN_POLL_MS);
    return () => window.clearInterval(id);
  }, [apiOk, load]);

  const mhByOrigin = useMemo(() => groupErrandMatchHistoryByOrigin(rawRows), [rawRows]);

  const { live, completed, unfilled } = useMemo(() => partitionErrandMonitorRows(rawRows), [rawRows]);

  const liveSorted = useMemo(() => {
    return [...live].sort((a, b) => {
      const ca = errandApplyCountFromOrigin(a);
      const cb = errandApplyCountFromOrigin(b);
      if (cb !== ca) return cb - ca;
      return String(a.id ?? '').localeCompare(String(b.id ?? ''));
    });
  }, [live]);

  const completedFiltered = useMemo(() => {
    const today = todayKeyKst();
    const from = /^\d{4}-\d{2}-\d{2}$/.test(dateFrom.trim()) ? dateFrom.trim() : today;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(dateTo.trim()) ? dateTo.trim() : today;
    const rows = [...completed].sort(
      (a, b) => errandCompletionTimestampMs(b) - errandCompletionTimestampMs(a),
    );
    return rows.filter((row) => {
      const day = errandCompletionDayKeyKst(row);
      if (!day) return false;
      return day >= from && day <= to;
    });
  }, [completed, dateFrom, dateTo]);

  const unfilledFiltered = useMemo(() => {
    const today = todayKeyKst();
    const from = /^\d{4}-\d{2}-\d{2}$/.test(dateFrom.trim()) ? dateFrom.trim() : today;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(dateTo.trim()) ? dateTo.trim() : today;
    const rows = [...unfilled].sort(
      (a, b) => resolveErrandListingDeadlineAtMs(b) - resolveErrandListingDeadlineAtMs(a),
    );
    return rows.filter((row) => {
      const day = errandListingDeadlineDayKeyKst(row);
      if (!day) return false;
      return day >= from && day <= to;
    });
  }, [unfilled, dateFrom, dateTo]);

  const liveTotalPages = Math.max(1, Math.ceil(liveSorted.length / TACTICAL_HUD_LIST_PAGE_SIZE));
  const completedTotalPages = Math.max(1, Math.ceil(completedFiltered.length / TACTICAL_HUD_LIST_PAGE_SIZE));
  const unfilledTotalPages = Math.max(1, Math.ceil(unfilledFiltered.length / TACTICAL_HUD_LIST_PAGE_SIZE));

  useEffect(() => {
    setLiveListPage((p) => Math.min(p, liveTotalPages));
  }, [liveTotalPages]);

  useEffect(() => {
    setCompletedListPage((p) => Math.min(p, completedTotalPages));
  }, [completedTotalPages]);

  useEffect(() => {
    setUnfilledListPage((p) => Math.min(p, unfilledTotalPages));
  }, [unfilledTotalPages]);

  useEffect(() => {
    setCompletedListPage(1);
    setUnfilledListPage(1);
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

  const paginatedUnfilledFiltered = useMemo(() => {
    const p = Math.min(Math.max(1, unfilledListPage), unfilledTotalPages);
    const start = (p - 1) * TACTICAL_HUD_LIST_PAGE_SIZE;
    return unfilledFiltered.slice(start, start + TACTICAL_HUD_LIST_PAGE_SIZE);
  }, [unfilledFiltered, unfilledListPage, unfilledTotalPages]);

  const detailApplicants = useMemo(() => {
    if (!detail?.origin) return [];
    const oid = String(detail.origin.id ?? '').trim();
    return oid ? [...(mhByOrigin.get(oid) ?? [])] : [];
  }, [detail, mhByOrigin]);

  const handleErrandDetailSave = useCallback(
    async (id: string, patch: Record<string, unknown>) => {
      await patchAdminJob(id, patch);
      await load();
      setDetail((prev) => {
        if (!prev || String(prev.origin.id ?? '') !== id) return prev;
        return { ...prev, origin: { ...prev.origin, ...patch } };
      });
    },
    [load],
  );

  const handleErrandDetailDelete = useCallback(
    async (id: string) => {
      await deleteAdminJob(id);
      setDetail(null);
      await load();
    },
    [load],
  );

  const headerDescription = (() => {
    if (mode === 'progress') {
      return (
        <>
          <span className="font-semibold text-amber-200/90">{`${ERRAND_CATEGORY_CANONICAL} 진행`}</span>은 다인 지원입니다. 목록에는{' '}
          <span className="text-amber-100/90">선착 지원자</span>만 보이고, 행을 누르면 지원자 전체를 컴팩트 표로 봅니다.
        </>
      );
    }
    if (mode === 'completed') {
      return (
        <>
          <span className="font-semibold text-emerald-200/90">{`${ERRAND_CATEGORY_CANONICAL} 완료`}</span> 이력입니다. 우측 상단의 날짜 범위로 완료
          시점을 필터링해 정산·통계 자료로 활용하세요.
        </>
      );
    }
    if (mode === 'unfilled') {
      return (
        <>
          <span className="font-semibold text-rose-200/90">{`${ERRAND_CATEGORY_CANONICAL}미체결`}</span>은 마감일이 지나 매칭되지
          않은 등록입니다. 날짜 범위는 <span className="text-rose-100/90">심부름마감일</span> 기준입니다.
        </>
      );
    }
    return (
      <>
        <span className="font-semibold text-amber-200/90">{ERRAND_CATEGORY_CANONICAL}</span>은 상품판매와 동일한{' '}
        <span className="text-cyan-200/90">전술 HUD 2열</span>·양방향 행입니다. 진행은 다인 지원: 목록에는{' '}
        <span className="text-amber-100/90">선착 지원자</span>만 보이고, 행을 누르면 지원자 전체를 컴팩트 표로 봅니다.
      </>
    );
  })();

  const rootClassName = (() => {
    if (mode === 'completed') return 'admin-page admin-errand_completed';
    if (mode === 'unfilled') return 'admin-page admin-errand_unfilled';
    if (mode === 'progress') return 'admin-page admin-errand_info';
    return 'admin-page admin-errand_info';
  })();

  return (
    <div className={`${rootClassName} flex flex-col gap-6 animate-[fadeIn_0.5s_ease-out]`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900/40 px-4 py-3 text-xs text-white/55">
          {headerDescription}{' '}
          {apiOk ? (
            <span className="text-emerald-200/80">
              (API: /realtime-monitoring/errand · 약 {ERRAND_ADMIN_POLL_MS / 1000}초 갱신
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

      {/* 완료 전용 화면에는 설정을 중복 노출하지 않는다 */}
      {showLive ? <ErrandAiDispatchSettingsCard /> : null}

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
                <span className="whitespace-nowrap">{`${ERRAND_CATEGORY_CANONICAL} 진행`}</span>
                <span className="inline-flex max-w-full items-center rounded-md border border-cyan-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-cyan-100/95 sm:text-[11px]">
                  {liveSorted.length}건
                </span>
              </>
            }
            titleIcon={<HandHelping size={22} strokeWidth={2.2} />}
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
            <ErrandTacticalRows
              variant="live"
              rows={paginatedLiveSorted}
              nowMs={nowMs}
              mhByOrigin={mhByOrigin}
              onSelectRow={(row) => setDetail({ origin: row, context: 'live' })}
            />
          </TacticalHudPanel>
        ) : null}

        {showCompleted ? (
          <TacticalHudPanel
            variant="employer"
            title={
              <>
                <span className="whitespace-nowrap">{`${ERRAND_CATEGORY_CANONICAL} 완료`}</span>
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
            <ErrandTacticalRows
              variant="completed"
              rows={paginatedCompletedFiltered}
              nowMs={nowMs}
              mhByOrigin={mhByOrigin}
              onSelectRow={(row) => setDetail({ origin: row, context: 'completed' })}
            />
          </TacticalHudPanel>
        ) : null}

        {showUnfilled ? (
          <TacticalHudPanel
            variant="employer"
            title={
              <>
                <span className="whitespace-nowrap">{`${ERRAND_CATEGORY_CANONICAL}미체결`}</span>
                <span className="inline-flex max-w-full items-center rounded-md border border-rose-500/25 bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums text-rose-100/95 sm:text-[11px]">
                  {unfilledFiltered.length}건
                </span>
              </>
            }
            titleIcon={<CircleOff size={22} strokeWidth={2.2} />}
            badge={
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
                  <Calendar size={14} className="shrink-0 text-white/45" aria-hidden />
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
                    aria-label="마감일 시작"
                  />
                  <span className="text-white/40">~</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
                    aria-label="마감일 종료"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const t = todayKeyKst();
                    setDateFrom(t);
                    setDateTo(t);
                  }}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-black text-rose-100 hover:bg-rose-500/25 sm:text-[11px]"
                >
                  오늘
                </button>
              </div>
            }
            className={TACTICAL_HUD_PANEL_FRAME_CLASS}
            footer={
              <TacticalHudPagination
                accent="emerald"
                page={unfilledListPage}
                totalPages={unfilledTotalPages}
                totalItems={unfilledFiltered.length}
                onPrev={() => setUnfilledListPage((p) => Math.max(1, p - 1))}
                onNext={() => setUnfilledListPage((p) => Math.min(unfilledTotalPages, p + 1))}
              />
            }
          >
            <ErrandTacticalRows
              variant="completed"
              rows={paginatedUnfilledFiltered}
              nowMs={nowMs}
              mhByOrigin={mhByOrigin}
              onSelectRow={(row) => setDetail({ origin: row, context: 'completed' })}
            />
          </TacticalHudPanel>
        ) : null}
      </div>

      {detail ? (
        <ErrandDetailModal
          origin={detail.origin}
          context={detail.context}
          applicants={detailApplicants}
          nowMs={nowMs}
          onClose={() => setDetail(null)}
          adminGrade={adminGrade}
          onSave={apiOk ? handleErrandDetailSave : undefined}
          onDelete={apiOk ? handleErrandDetailDelete : undefined}
        />
      ) : null}
    </div>
  );
}
