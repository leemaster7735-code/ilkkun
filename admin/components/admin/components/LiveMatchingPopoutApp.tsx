import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, HardHat, RefreshCw, X } from 'lucide-react';
import TacticalHudPanel from './TacticalHudPanel';
import LiveMatchingTacticalRows from './LiveMatchingTacticalRows';
import TacHudLiveRecruitingMark from './TacHudLiveRecruitingMark';
import TacticalHudPagination from './TacticalHudPagination';
import {
  LIVE_MATCHING_BROADCAST_CHANNEL,
  LIVE_MATCHING_BC_STALE_MS,
  type LiveMatchingBroadcastMessage,
} from '../../../services/monitoring/liveMatchingSyncChannel';
import { fetchLiveMatchingAdmin, isLiveMatchingAdminApiEnabled } from '../../../services/admin/liveMatchingAdminApi';
import { liveAdminRowToMockUser } from '../../../services/admin/liveMatchingRowMapping';
import LiveMatchDetailModal from '../modals/LiveMatchDetailModal';
import type { MockUser } from '../types';
import { MOCK_SEEKERS, MOCK_EMPLOYERS } from '../data/mockAdminData';
import { moveWindowToNextMonitor } from '../../../services/monitoring/cycleWindowAcrossScreens';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import { TACTICAL_HUD_LIST_PAGE_SIZE, TACTICAL_HUD_PANEL_FRAME_CLASS } from '../constants/tacticalHudListSettings';

type Props = { variant: 'worker' | 'employer' };

function fingerprint(w: MockUser[], e: MockUser[], err: string | null): string {
  return JSON.stringify({ err, w: w.map((x) => x.id), e: e.map((x) => x.id) });
}

const LiveMatchingPopoutApp: React.FC<Props> = ({ variant }) => {
  const [workers, setWorkers] = useState<MockUser[]>([]);
  const [employers, setEmployers] = useState<MockUser[]>([]);
  const [listPage, setListPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [silentSpin, setSilentSpin] = useState(false);
  const [liveMatchDetail, setLiveMatchDetail] = useState<MockUser | null>(null);
  const lastPrintRef = useRef<string | null>(null);
  const lastBcAtRef = useRef<number | null>(null);
  const mountAbortRef = useRef<AbortController | null>(null);
  const fetchInFlightRef = useRef(false);

  const applySnap = useCallback((w: MockUser[], e: MockUser[], err: string | null, fromBc: boolean) => {
    if (fromBc) {
      lastBcAtRef.current = Date.now();
    }
    const fp = fingerprint(w, e, err);
    if (lastPrintRef.current === fp) return;
    lastPrintRef.current = fp;
    setWorkers(w);
    setEmployers(e);
    setError(err);
  }, []);

  const fetchLocal = useCallback(async () => {
    if (fetchInFlightRef.current) return;
    const fed = lastBcAtRef.current;
    if (fed != null && Date.now() - fed < LIVE_MATCHING_BC_STALE_MS) return;
    fetchInFlightRef.current = true;
    setSilentSpin(true);
    try {
      if (isLiveMatchingAdminApiEnabled()) {
        const data = await fetchLiveMatchingAdmin(mountAbortRef.current?.signal);
        applySnap(
          (data.personal || []).map(liveAdminRowToMockUser),
          (data.corporate || []).map(liveAdminRowToMockUser),
          null,
          false,
        );
      } else {
        const now = Date.now();
        const within = (d?: string) => {
          if (!d) return true;
          return now - new Date(d).getTime() < 30 * 60 * 1000;
        };
        applySnap(
          MOCK_SEEKERS.filter((u) => within(u.date)),
          MOCK_EMPLOYERS.filter((u) => within(u.date)),
          null,
          false,
        );
      }
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') return;
      applySnap([], [], err instanceof Error ? err.message : String(err), false);
    } finally {
      fetchInFlightRef.current = false;
      setSilentSpin(false);
    }
  }, [applySnap]);

  useEffect(() => {
    document.documentElement.classList.add('live-matching-popout');
    document.body.classList.add('live-matching-popout');
    mountAbortRef.current = new AbortController();
    return () => {
      document.documentElement.classList.remove('live-matching-popout');
      document.body.classList.remove('live-matching-popout');
      mountAbortRef.current?.abort();
      mountAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    const bc = new BroadcastChannel(LIVE_MATCHING_BROADCAST_CHANNEL);
    const onMsg = (ev: MessageEvent<unknown>) => {
      const d = ev.data as LiveMatchingBroadcastMessage | undefined;
      if (d?.type === 'snapshot') {
        applySnap(d.workers ?? [], d.employers ?? [], d.error ?? null, true);
        setSilentSpin(false);
      }
    };
    bc.addEventListener('message', onMsg);
    const tick = () => {
      setSilentSpin(true);
      try {
        bc.postMessage({ type: 'requestDataRefresh' } as LiveMatchingBroadcastMessage);
      } catch {
        setSilentSpin(false);
      }
    };
    try {
      bc.postMessage({ type: 'requestSnapshot' } as LiveMatchingBroadcastMessage);
    } catch {
      /* ignore */
    }
    tick();
    const iv = window.setInterval(tick, ADMIN_API_POLL_MS);
    return () => {
      window.clearInterval(iv);
      bc.removeEventListener('message', onMsg);
      bc.close();
    };
  }, [applySnap]);

  useEffect(() => {
    const id = window.setInterval(() => void fetchLocal(), ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [fetchLocal]);

  const rows = variant === 'worker' ? workers : employers;
  const totalPages = Math.max(1, Math.ceil(rows.length / TACTICAL_HUD_LIST_PAGE_SIZE));

  useEffect(() => {
    setListPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  const paginatedRows = useMemo(() => {
    const p = Math.min(Math.max(1, listPage), totalPages);
    const start = (p - 1) * TACTICAL_HUD_LIST_PAGE_SIZE;
    return rows.slice(start, start + TACTICAL_HUD_LIST_PAGE_SIZE);
  }, [rows, listPage, totalPages]);

  const titleIcon = variant === 'worker' ? <HardHat size={22} strokeWidth={2.2} /> : <Briefcase size={22} strokeWidth={2.2} />;
  const count = rows.length;

  return (
    <div
      id="admin-scope"
      className="relative box-border flex h-[100dvh] min-h-0 w-[100vw] flex-col overflow-hidden bg-[#0b0f14] p-0 text-white"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-4 py-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-sm font-bold text-cyan-100 sm:text-base">
            {titleIcon}
            <span className="truncate">{variant === 'worker' ? '개인회원' : '기업회원'} · 분리 창</span>
            <TacHudLiveRecruitingMark className="scale-90" />
          </h1>
          <p className="mt-0.5 text-[10px] text-white/45 sm:text-[11px]">
            메인 실시간매칭과 BroadcastChannel 동기화 · 등록 {count}명
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void moveWindowToNextMonitor(window)}
            className="rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-bold text-white/70 hover:bg-white/10"
          >
            다음 화면으로
          </button>
          <button
            type="button"
            onClick={() => void fetchLocal()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-bold text-white/80 hover:bg-white/10"
          >
            <RefreshCw size={12} className={silentSpin ? 'animate-spin' : ''} />
            새로고침
          </button>
          <button
            type="button"
            onClick={() => window.close()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[10px] font-bold text-rose-100 hover:bg-rose-500/20"
          >
            <X size={14} />
            닫기
          </button>
        </div>
      </header>
      {error ? (
        <div className="shrink-0 border-b border-rose-500/25 bg-rose-950/30 px-4 py-2 text-xs text-rose-200">{error}</div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-2 sm:p-3">
        <TacticalHudPanel
          variant={variant === 'worker' ? 'worker' : 'employer'}
          title={
            <>
              <span className="whitespace-nowrap">{variant === 'worker' ? '개인회원' : '기업회원'}</span>
              <span
                className={`inline-flex max-w-full items-center rounded-md border px-2 py-0.5 text-[10px] font-bold tabular-nums sm:text-[11px] ${
                  variant === 'worker'
                    ? 'border-cyan-500/25 bg-black/25 text-cyan-100/95'
                    : 'border-purple-500/25 bg-black/25 text-purple-100/95'
                }`}
              >
                등록 {count}
              </span>
            </>
          }
          titleIcon={titleIcon}
          badge={<TacHudLiveRecruitingMark className="shrink-0" />}
          className={`${TACTICAL_HUD_PANEL_FRAME_CLASS} min-h-0 flex-1`}
          footer={
            <TacticalHudPagination
              accent={variant === 'worker' ? 'cyan' : 'violet'}
              page={listPage}
              totalPages={totalPages}
              totalItems={rows.length}
              onPrev={() => setListPage((p) => Math.max(1, p - 1))}
              onNext={() => setListPage((p) => Math.min(totalPages, p + 1))}
            />
          }
        >
          <LiveMatchingTacticalRows
            variant={variant}
            rows={paginatedRows}
            onSelectRow={(row) => setLiveMatchDetail(row)}
          />
        </TacticalHudPanel>
      </div>
      <LiveMatchDetailModal row={liveMatchDetail} context="live" onClose={() => setLiveMatchDetail(null)} />
    </div>
  );
};

export default LiveMatchingPopoutApp;
