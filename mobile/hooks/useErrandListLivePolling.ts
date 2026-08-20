/**
 * 심부름 목록 — SSE·가시성 1회 갱신만 (주기 HTTP 없음).
 */
import { useEffect, useRef } from 'react';
import { subscribeEventDrivenGate } from '../services/realtime/eventDrivenPollPolicy';

export type ErrandListLiveLoadOpts = {
  bustLiveCache?: boolean;
};

export type ErrandListLivePollingOpts = {
  fastPoll?: boolean;
};

const VISIBILITY_HARD_BUST_AFTER_MS = 45_000;

export function useErrandListLivePolling(
  pageActive: boolean,
  reload: (opts?: ErrandListLiveLoadOpts) => void | Promise<void>,
  options: ErrandListLivePollingOpts = {},
): void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const hiddenAtRef = useRef<number | null>(null);
  const fastPoll = options.fastPoll === true;

  useEffect(() => {
    if (!pageActive) return;

    const tick = (hard?: boolean) => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void reloadRef.current({ bustLiveCache: hard === true });
    };

    tick(false);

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
  }, [pageActive, fastPoll]);
}
