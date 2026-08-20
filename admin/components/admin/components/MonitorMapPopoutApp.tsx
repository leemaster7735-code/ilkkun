import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, RefreshCw, X } from 'lucide-react';
import RealtimeMonitoringMap from './RealtimeMonitoringMap';
import {
  MONITOR_MAP_AUTO_SYNC_MS,
  MONITOR_MAP_BROADCAST_CHANNEL,
  type MonitorMapBroadcastMessage,
} from '../../../services/monitoring/monitorMapSyncChannel';
import {
  loadRealtimeMonitoringPayload,
  type MonitorMatchArrow,
  type MonitorMemberPin,
  type MonitorTradePin,
} from '../../../services/monitoring/realtimeMonitoringPayload';
import { moveWindowToNextMonitor } from '../../../services/monitoring/cycleWindowAcrossScreens';
import { ADMIN_API_BC_STALE_MS } from '../../../services/admin/adminApiPollInterval';
import { ensureNaverMapsScriptTagPresent, getNaverMapNcpClientId } from '../../../services/map/naverMapsLoader';
import TacHudLiveRecruitingMark from './TacHudLiveRecruitingMark';

type Snapshot = {
  matchArrows: MonitorMatchArrow[];
  tradePins: MonitorTradePin[];
  memberPins: MonitorMemberPin[];
  error: string | null;
};

function snapshotFingerprint(s: Snapshot): string {
  return JSON.stringify({
    e: s.error,
    m: s.matchArrows,
    t: s.tradePins,
    p: s.memberPins,
  });
}

/** 메인에서 스냅샷을 받은 뒤 이 시간 안이면 “동기화 모드” — 로컬 fetch로 덮어쓰지 않음(데이터 불일치·깜빡임 방지) */
const BC_FEED_STALE_MS = Math.max(ADMIN_API_BC_STALE_MS, MONITOR_MAP_AUTO_SYNC_MS * 2);

/** BC 응답이 동기라도 원본과 같이 새로고침 아이콘 회전이 잠깐 보이도록 */
const MONITOR_POPOUT_SYNC_SPIN_MIN_MS = 400;
/** 메인이 없어 스냅샷이 오지 않을 때 회전이 멈추도록 */
const MONITOR_POPOUT_SYNC_SPIN_FAILSAFE_MS = 10_000;

/**
 * 분리 창 `#/monitor-map-popout`
 *
 * - **메인과 동일 데이터**: `BroadcastChannel` 스냅샷만 사용(메인이 5초마다 갱신·변경 시 브로드캐스트).
 * - **동기화 tick**: `requestDataRefresh` — 메인이 `fetchMonitorPayload({ silent: true })` 실행(원본과 동일한 로딩 구간). 완료 후 브로드캐스트 스냅샷으로 스피너 종료.
 * - **메인 없음**: 일정 시간 스냅샷이 없으면 로컬 `loadRealtimeMonitoringPayload`만 주기 실행(회원 목록은 메인과 완전 동일하진 않을 수 있음).
 * - **동일 페이로드**: 직렬화 비교로 `setState` 생략 → 레이어 불필요 재그리기·번쩍임 완화.
 */
const MonitorMapPopoutApp: React.FC = () => {
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [resizeSignal, setResizeSignal] = useState(0);
  const [moveMsg, setMoveMsg] = useState<string | null>(null);
  const [sdkNote, setSdkNote] = useState<string | null>(null);
  /** 메인이 스냅샷을 보낼 때마다 갱신(데이터가 같아도 표시만 업데이트 → 5초 주기 확인용) */
  const [lastBcPingAt, setLastBcPingAt] = useState<number | null>(null);
  /** 원본 실시간관제 탭과 동일: 자동 동기/로컬 fetch 중 새로고침 아이콘 회전 */
  const [monitorSilentRefreshing, setMonitorSilentRefreshing] = useState(false);

  /** 언마운트 시에만 abort — 주기적 fetch끼리는 서로 abort 하지 않음 */
  const mountAbortRef = useRef<AbortController | null>(null);
  const fetchInFlightRef = useRef(false);
  /** 메인이 마지막으로 스냅샷을 보낸 시각(없으면 단독 모드로 간주) */
  const lastBcSnapshotAtRef = useRef<number | null>(null);
  const lastSnapPrintRef = useRef<string | null>(null);
  const bcSyncSpinStartRef = useRef<number | null>(null);
  const bcSyncSpinClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bcSyncSpinFailsafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.classList.add('monitor-map-popout');
    document.body.classList.add('monitor-map-popout');
    mountAbortRef.current = new AbortController();
    return () => {
      document.documentElement.classList.remove('monitor-map-popout');
      document.body.classList.remove('monitor-map-popout');
      mountAbortRef.current?.abort();
      mountAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const id = getNaverMapNcpClientId();
         
        console.log('[MonitorMapPopout] 네이버 Client ID', id ? `len=${id.length}` : '없음');
        if (!id) {
          const msg = 'NCP Client ID 없음 — .env 의 VITE_NAVER_MAP_NCP_CLIENT_ID 또는 배포 index 주입 확인';
          setSdkNote(msg);
           
          console.error('[MonitorMapPopout]', msg);
          return;
        }
        await ensureNaverMapsScriptTagPresent();
         
        console.log('[MonitorMapPopout] maps.js 스크립트 태그 보장 완료');
      } catch (e) {
         
        console.error('[MonitorMapPopout] maps.js 보장 실패:', e);
        setSdkNote(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const clearBcSyncSpinTimer = useCallback(() => {
    if (bcSyncSpinClearTimerRef.current) {
      window.clearTimeout(bcSyncSpinClearTimerRef.current);
      bcSyncSpinClearTimerRef.current = null;
    }
  }, []);

  const clearBcSyncFailsafeTimer = useCallback(() => {
    if (bcSyncSpinFailsafeTimerRef.current) {
      window.clearTimeout(bcSyncSpinFailsafeTimerRef.current);
      bcSyncSpinFailsafeTimerRef.current = null;
    }
  }, []);

  const beginBcSyncSpin = useCallback(() => {
    clearBcSyncSpinTimer();
    clearBcSyncFailsafeTimer();
    bcSyncSpinStartRef.current = Date.now();
    setMonitorSilentRefreshing(true);
    bcSyncSpinFailsafeTimerRef.current = window.setTimeout(() => {
      bcSyncSpinFailsafeTimerRef.current = null;
      bcSyncSpinStartRef.current = null;
      clearBcSyncSpinTimer();
      setMonitorSilentRefreshing(false);
    }, MONITOR_POPOUT_SYNC_SPIN_FAILSAFE_MS);
  }, [clearBcSyncSpinTimer, clearBcSyncFailsafeTimer]);

  const endBcSyncSpinAfterSnapshot = useCallback(() => {
    const t0 = bcSyncSpinStartRef.current;
    if (t0 == null) return;
    clearBcSyncFailsafeTimer();
    const elapsed = Date.now() - t0;
    const rest = Math.max(0, MONITOR_POPOUT_SYNC_SPIN_MIN_MS - elapsed);
    clearBcSyncSpinTimer();
    bcSyncSpinClearTimerRef.current = window.setTimeout(() => {
      bcSyncSpinClearTimerRef.current = null;
      bcSyncSpinStartRef.current = null;
      setMonitorSilentRefreshing(false);
    }, rest);
  }, [clearBcSyncSpinTimer, clearBcSyncFailsafeTimer]);

  useEffect(() => {
    return () => {
      clearBcSyncSpinTimer();
      clearBcSyncFailsafeTimer();
    };
  }, [clearBcSyncSpinTimer, clearBcSyncFailsafeTimer]);

  const applySnapshot = useCallback((p: Snapshot, opts?: { fromBc?: boolean }) => {
    if (opts?.fromBc) {
      const t = Date.now();
      lastBcSnapshotAtRef.current = t;
      setLastBcPingAt(t);
    } else if (opts?.fromBc === false) {
      setLastBcPingAt(null);
    }
    const fp = snapshotFingerprint(p);
    if (lastSnapPrintRef.current === fp) return;
    lastSnapPrintRef.current = fp;
    setSnap(p);
  }, []);

  /** 메인 창과 동기화: 스냅샷 수신 + 주기적으로 메인에 원본과 동일한 silent 갱신 요청(스피너는 fetch 구간과 맞춤) */
  useEffect(() => {
    const bc = new BroadcastChannel(MONITOR_MAP_BROADCAST_CHANNEL);
    const onMsg = (ev: MessageEvent<unknown>) => {
      const d = ev.data as MonitorMapBroadcastMessage | undefined;
      if (d?.type === 'snapshot') {
        if (import.meta.env.DEV) {
           
          console.log('[MonitorMapPopout] BroadcastChannel snapshot 수신', {
            matches: d.matchArrows.length,
            trades: d.tradePins.length,
            members: (d.memberPins ?? []).length,
          });
        }
        applySnapshot(
          {
            matchArrows: d.matchArrows,
            tradePins: d.tradePins,
            memberPins: d.memberPins ?? [],
            error: d.error ?? null,
          },
          { fromBc: true },
        );
        endBcSyncSpinAfterSnapshot();
      }
    };
    bc.addEventListener('message', onMsg);
    try {
      bc.postMessage({ type: 'requestSnapshot' });
    } catch {
      /* ignore */
    }
    const tick = () => {
      beginBcSyncSpin();
      try {
        bc.postMessage({ type: 'requestDataRefresh' });
      } catch (e) {
         
        console.error('[MonitorMapPopout] BroadcastChannel post 실패:', e);
        bcSyncSpinStartRef.current = null;
        setMonitorSilentRefreshing(false);
      }
    };
    tick();
    const iv = window.setInterval(tick, MONITOR_MAP_AUTO_SYNC_MS);
    return () => {
      window.clearInterval(iv);
      bc.removeEventListener('message', onMsg);
      bc.close();
      clearBcSyncSpinTimer();
      clearBcSyncFailsafeTimer();
      bcSyncSpinStartRef.current = null;
    };
  }, [
    applySnapshot,
    beginBcSyncSpin,
    endBcSyncSpinAfterSnapshot,
    clearBcSyncSpinTimer,
    clearBcSyncFailsafeTimer,
  ]);

  /**
   * 메인이 꺼져 있거나 BC가 끊겼을 때만 의미 있는 로컬 페이로드.
   * 메인이 스냅샷을 주는 동안에는 호출하지 않음(회원 목록 없는 로컬 결과가 화면을 번갈아 덮는 문제 방지).
   */
  const fetchData = useCallback(async () => {
    if (fetchInFlightRef.current) {
      if (import.meta.env.DEV) {
         
        console.log('[MonitorMapPopout] fetchData 건너뜀 — 이전 요청 진행 중');
      }
      return;
    }
    fetchInFlightRef.current = true;
    clearBcSyncSpinTimer();
    clearBcSyncFailsafeTimer();
    bcSyncSpinStartRef.current = null;
    setMonitorSilentRefreshing(true);
    try {
      if (import.meta.env.DEV) {
         
        console.log('[MonitorMapPopout] fetchData 시작…');
      }
      const p = await loadRealtimeMonitoringPayload({
        signal: mountAbortRef.current?.signal,
      });
      const fed = lastBcSnapshotAtRef.current;
      const bcFresh = fed != null && Date.now() - fed < BC_FEED_STALE_MS;
      if (bcFresh) {
        if (import.meta.env.DEV) {
           
          console.log('[MonitorMapPopout] 로컬 fetch 완료 — 메인 스냅샷이 더 최신이면 적용 생략');
        }
        return;
      }
      applySnapshot(
        {
          matchArrows: p.matchArrows,
          tradePins: p.tradePins,
          memberPins: p.memberPins,
          error: null,
        },
        { fromBc: false },
      );
      if (import.meta.env.DEV) {
         
        console.log('[MonitorMapPopout] fetchData 성공(로컬)', {
          matches: p.matchArrows.length,
          trades: p.tradePins.length,
          members: p.memberPins.length,
        });
      }
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return;
       
      console.error('[MonitorMapPopout] fetchData 실패:', e);
      const msg = e instanceof Error ? e.message : String(e);
      setSnap((prev) => {
        const next: Snapshot = prev
          ? { ...prev, error: msg }
          : {
              matchArrows: [] as MonitorMatchArrow[],
              tradePins: [] as MonitorTradePin[],
              memberPins: [] as MonitorMemberPin[],
              error: msg,
            };
        const fp = snapshotFingerprint(next);
        if (lastSnapPrintRef.current === fp) return prev;
        lastSnapPrintRef.current = fp;
        return next;
      });
    } finally {
      fetchInFlightRef.current = false;
      setMonitorSilentRefreshing(false);
    }
  }, [applySnapshot, clearBcSyncSpinTimer, clearBcSyncFailsafeTimer]);

  /** 메인 BC가 최근에 없을 때만 주기 로컬 fetch — 메인과 병행 시 데이터·참조 충돌로 지도가 번쩍이던 원인 제거 */
  useEffect(() => {
    let dead = false;
    let id: ReturnType<typeof setInterval> | null = null;
    let bootTimer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      if (dead) return;
      const fed = lastBcSnapshotAtRef.current;
      const bcFresh = fed != null && Date.now() - fed < BC_FEED_STALE_MS;
      if (bcFresh) return;
      void fetchData();
    };
    /** 첫 틱을 약간 지연해 메인이 보낸 스냅샷이 먼저 오도록(로컬 무멤버 결과 선적용 방지) */
    bootTimer = window.setTimeout(() => {
      bootTimer = null;
      if (!dead) void run();
    }, 700);
    id = window.setInterval(run, MONITOR_MAP_AUTO_SYNC_MS);
    return () => {
      dead = true;
      if (bootTimer) window.clearTimeout(bootTimer);
      if (id) window.clearInterval(id);
    };
  }, [fetchData]);

  useEffect(() => {
    const bump = () => setResizeSignal((n) => n + 1);
    window.addEventListener('resize', bump);
    window.visualViewport?.addEventListener('resize', bump);
    return () => {
      window.removeEventListener('resize', bump);
      window.visualViewport?.removeEventListener('resize', bump);
    };
  }, []);

  const handleMoveMonitor = useCallback(async () => {
    setMoveMsg(null);
    const r = await moveWindowToNextMonitor(window);
    if (!r.ok) setMoveMsg(r.message);
  }, []);

  return (
    <div
      id="admin-scope"
      className="relative box-border flex h-[100dvh] min-h-0 w-[100vw] flex-col overflow-hidden bg-black p-2 text-white sm:p-3"
    >
      {moveMsg ? (
        <p className="pointer-events-none absolute left-2 right-2 top-2 z-40 rounded border border-amber-500/40 bg-amber-950/95 px-2 py-1 text-center text-[11px] text-amber-100">
          {moveMsg}
        </p>
      ) : null}
      {sdkNote ? (
        <p className="pointer-events-none absolute left-2 right-2 top-12 z-40 rounded border border-rose-500/40 bg-rose-950/95 px-2 py-1.5 text-center text-[11px] text-rose-100">
          {sdkNote}
        </p>
      ) : null}

      {/* 원본 실시간관제 카드와 동일: 상단 툴바 + 아래 지도 영역 */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/55 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-3 sm:px-4">
          <div className="min-w-0">
            <h3 className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold text-emerald-200 sm:text-base">
              <MapPin size={20} className="shrink-0 text-emerald-400" aria-hidden />
              <span className="truncate">실시간관제지도 (분리)</span>
              <TacHudLiveRecruitingMark className="shrink-0" />
            </h3>
            <p className="mt-0.5 truncate text-[10px] text-white/45 sm:text-[11px]">
              {lastBcPingAt != null
                ? `메인 동기 ${new Date(lastBcPingAt).toLocaleTimeString()} · ${MONITOR_MAP_AUTO_SYNC_MS / 1000}초마다 갱신(원본과 동일)`
                : `메인 미연결 시 로컬 로드 · ${MONITOR_MAP_AUTO_SYNC_MS / 1000}초 주기`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleMoveMonitor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-2 py-2 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/20 sm:px-3 sm:text-xs"
            >
              모니터 이동
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                beginBcSyncSpin();
                try {
                  const bc = new BroadcastChannel(MONITOR_MAP_BROADCAST_CHANNEL);
                  bc.postMessage({ type: 'requestDataRefresh' });
                  bc.close();
                } catch {
                  clearBcSyncSpinTimer();
                  clearBcSyncFailsafeTimer();
                  bcSyncSpinStartRef.current = null;
                  setMonitorSilentRefreshing(false);
                }
                const fed = lastBcSnapshotAtRef.current;
                const bcFresh = fed != null && Date.now() - fed < BC_FEED_STALE_MS;
                if (!bcFresh) void fetchData();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2 py-2 text-[11px] font-bold text-white/85 hover:bg-white/10 sm:px-3 sm:text-xs"
              aria-label="데이터 새로고침"
            >
              <RefreshCw
                size={16}
                className={monitorSilentRefreshing ? 'ilk-monitor-refresh-spin animate-spin' : ''}
                aria-hidden
              />
              새로고침
            </button>
            <button
              type="button"
              onClick={() => window.close()}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-white/80 hover:bg-white/10"
              aria-label="닫기"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {snap?.error ? (
          <p className="shrink-0 border-b border-rose-500/20 bg-rose-950/35 px-3 py-2 text-xs text-rose-300/95 whitespace-pre-wrap sm:px-4 sm:text-sm">
            {snap.error}
          </p>
        ) : null}

        <div
          id="map-container"
          ref={mapWrapRef}
          className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-black"
        >
          {snap ? (
            <RealtimeMonitoringMap
              matchArrows={snap.matchArrows}
              tradePins={snap.tradePins}
              memberPins={snap.memberPins}
              dataLoading={false}
              dataError={snap.error}
              frameless
              fillViewport={false}
              className="min-h-0 flex-1"
              resizeSignal={resizeSignal}
            />
          ) : (
            <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-sm text-white/50">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500/30 border-t-emerald-400" />
              <p>관제 데이터를 불러오는 중…</p>
              <p className="text-xs text-white/35">메인 관리자 창을 켜 두면 원본과 동일하게 갱신됩니다.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MonitorMapPopoutApp;
