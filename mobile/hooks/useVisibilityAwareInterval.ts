import { useEffect, useRef } from 'react';
import {
  shouldAllowPeriodicHttpPoll,
  subscribeEventDrivenGate,
} from '../services/realtime/eventDrivenPollPolicy';

/**
 * 상세·MH 모달 스냅샷 갱신 — 주기 HTTP 없음.
 * 열림·탭 복귀·SSE 재연결 때 1회만 callback.
 */
export function useVisibilityAwareInterval(callback: () => void, delayMs: number, enabled: boolean) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    if (!enabled || delayMs <= 0) return;

    const fire = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      /** 주기 interval 은 shouldAllowPeriodicHttpPoll()===false 로 영구 차단. 여기 1회 GET 만. */
      void shouldAllowPeriodicHttpPoll();
      cbRef.current();
    };

    fire();
    const onVis = () => {
      if (document.visibilityState === 'visible') fire();
    };
    document.addEventListener('visibilitychange', onVis);
    const unsubGate = subscribeEventDrivenGate((live) => {
      if (live) fire();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      unsubGate();
    };
  }, [enabled, delayMs]);
}
