import { RealtimeClient } from './RealtimeClient';
import { isRealtimePushEnabled } from '../api/apiConfig';

/** SSE 연결 여부 — 폴링 대신 이벤트 갱신 사용 */
export function isRealtimeSseConnected(): boolean {
  if (!isRealtimePushEnabled()) return false;
  return RealtimeClient.instance.isSseConnected;
}

/** SSE 연결 상태 변화 — eventDrivenPollPolicy·폴링 훅이 구독 */
export function subscribeRealtimeSseGate(
  listener: (connected: boolean) => void,
): () => void {
  return RealtimeClient.instance.subscribeSseGate(listener);
}

/** 폴링 비활성화 시에만 쓰는 느린 폴백 주기(ms) — SSE 끊김 대비 */
export const REALTIME_DISCONNECTED_FALLBACK_POLL_MS = 120_000;

/**
 * @deprecated SSE 연결 중 safety interval 제거 — 100% 이벤트 드리븐.
 * 하위 호환용 상수만 유지(끊김 폴백 최소 주기 clamp).
 */
export const REALTIME_SSE_SAFETY_POLL_MS = REALTIME_DISCONNECTED_FALLBACK_POLL_MS;
