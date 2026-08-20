/**
 * 구인·구직·일당·아르바이트 — 라이브 목록은 SSE·가시성 1회 갱신만 (주기 HTTP 없음).
 */
import { useEffect, useRef } from 'react';
import { subscribeEventDrivenGate } from '../services/realtime/eventDrivenPollPolicy';

export type RecruitMenuLiveListLoadOpts = {
  silent?: boolean;
  bustLiveCache?: boolean;
  force?: boolean;
};

export type RecruitMenuLiveListPollingOpts = {
  hasWarmCache?: () => boolean;
  matchEventVersion?: number;
  realtimeDemand?: boolean;
};

const VISIBILITY_HARD_BUST_AFTER_MS = 45_000;

export function useRecruitMenuLiveListPolling(
  pageActive: boolean,
  loadPostings: (opts?: RecruitMenuLiveListLoadOpts) => void | Promise<void>,
  isMutationIdle: () => boolean,
  options: RecruitMenuLiveListPollingOpts = {},
): void {
  const loadRef = useRef(loadPostings);
  const idleRef = useRef(isMutationIdle);
  const hasWarmCacheRef = useRef(options.hasWarmCache);
  const hiddenAtRef = useRef<number | null>(null);
  loadRef.current = loadPostings;
  idleRef.current = isMutationIdle;
  hasWarmCacheRef.current = options.hasWarmCache;

  const realtimeDemand = options.realtimeDemand !== false;

  useEffect(() => {
    if (!pageActive) return;

    const runLoad = (opts: RecruitMenuLiveListLoadOpts) => {
      if (!idleRef.current()) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void loadRef.current(opts);
    };

    const tick = (hardBust: boolean) => {
      runLoad({
        silent: true,
        bustLiveCache: hardBust,
        force: hardBust,
      });
    };

    const warm = hasWarmCacheRef.current?.() ?? false;
    tick(!warm);

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        const awayMs = hiddenAt != null ? Date.now() - hiddenAt : 0;
        tick(awayMs >= VISIBILITY_HARD_BUST_AFTER_MS);
        return;
      }
      hiddenAtRef.current = Date.now();
    };

    document.addEventListener('visibilitychange', onVis);
    const unsubGate = subscribeEventDrivenGate((live) => {
      if (live) tick(false);
    });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      unsubGate();
    };
  }, [pageActive, realtimeDemand, options.matchEventVersion ?? 0]);
}
