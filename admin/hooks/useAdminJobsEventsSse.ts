import { useEffect, useRef } from 'react';
import { getAdminNodeApiBase } from '../services/api/adminNodeApi';

function streamUrl(): string {
  const base = getAdminNodeApiBase().replace(/\/$/, '');
  return `${base}/jobs/events/stream`;
}

/**
 * 관리자 — Node SSE(`/api/jobs/events/stream`) 구독
 * jobs_list_refresh · recruit_mh_sync 수신 시 콜백(폴링 대체)
 *
 * 끊김 방지 핵심:
 * - onEvent 는 ref 로만 사용 → 콜백 identity 가 바뀌어도 EventSource 를 다시 만들지 않음
 *   (이전엔 deps 에 onEvent 가 있어 매 렌더/상태변경마다 연결이 끊겼다 다시 맺힘)
 * - onerror 시 backoff(1~5s) 재연결
 * - online/focus/visibility 복귀 시 즉시 재연결(backoff 대기 없이)
 */
export function useAdminJobsEventsSse(
  enabled: boolean,
  onEvent: (name: string, payload: Record<string, unknown>) => void,
): void {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let es: EventSource | null = null;
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const clearTimer = () => {
      if (reconnectTimer != null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (closed || reconnectTimer != null) return;
      const delay = Math.min(1000 * 2 ** attempt, 5000);
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        open();
      }, delay);
    };

    const open = () => {
      if (closed) return;
      try {
        es = new EventSource(streamUrl());
        es.onopen = () => {
          attempt = 0;
        };
        es.onmessage = (ev) => {
          attempt = 0;
          try {
            const data = JSON.parse(String(ev.data || '{}')) as {
              name?: string;
              payload?: Record<string, unknown>;
            };
            const name = String(data?.name || '').trim();
            if (!name) return;
            onEventRef.current(
              name,
              data.payload && typeof data.payload === 'object' ? data.payload : {},
            );
          } catch {
            /* ignore */
          }
        };
        es.onerror = () => {
          if (closed) return;
          try {
            es?.close();
          } catch {
            /* ignore */
          }
          es = null;
          scheduleReconnect();
        };
      } catch {
        es = null;
        scheduleReconnect();
      }
    };

    /** 백그라운드 복귀·네트워크 복구 시 즉시 재연결 */
    const kick = () => {
      if (closed) return;
      if (es && es.readyState === EventSource.OPEN) return;
      clearTimer();
      attempt = 0;
      open();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') kick();
    };
    window.addEventListener('online', kick);
    window.addEventListener('focus', kick);
    document.addEventListener('visibilitychange', onVis);

    open();

    return () => {
      closed = true;
      clearTimer();
      window.removeEventListener('online', kick);
      window.removeEventListener('focus', kick);
      document.removeEventListener('visibilitychange', onVis);
      try {
        es?.close();
      } catch {
        /* ignore */
      }
      es = null;
    };
  }, [enabled]);
}
