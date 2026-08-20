/**
 * HTTP 주기 폴링 게이트.
 * 목록·채팅 REST interval 은 금지. AI offer 만 Native FGS 또는 (웹/FGS 실패) JS 안전망.
 */
import { MOBILE_ERRAND_AI_OFFER_SOFT_POLL_MS } from '../../constants/mobileTiming';
import { isRealtimePushEnabled } from '../api/apiConfig';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { isRealtimeSseConnected, subscribeRealtimeSseGate } from './realtimeConnection';

/** SSE grace 포함 "실시간 라이브" */
export function isEventDrivenRealtimeLive(): boolean {
  return isRealtimePushEnabled() && isRealtimeSseConnected();
}

/**
 * 목록·채팅·MH REST 주기 폴링 — 항상 금지.
 * 갱신은 SSE/FCM/가시성 복귀 1회 GET 만 허용.
 */
export function shouldAllowPeriodicHttpPoll(_purpose?: string): boolean {
  return false;
}

/**
 * AI offer/active JS 안전망 — **웹 브라우저 + SSE 끊김** 조합에서만.
 *
 * 앱(APK)은 제안 수신을 전부 플랫폼 채널이 맡는다: 포그라운드는 SSE
 * `errand_dispatch_offer`, 백그라운드는 Data-only FCM, 최후 보루가 Native FGS.
 * 그래서 WebView 는 주기 HTTP 를 **한 개도** 돌리지 않는다. 예전엔 이 함수가
 * FGS 실행 여부만 보고 true 를 돌려줘, SSE 가 멀쩡한데도 12초마다 offer/active 를
 * 때렸고 그게 AI ON 발열의 한 축이었다.
 *
 * 웹은 FGS·FCM 이 없으므로 SSE 가 grace 를 넘겨 끊긴 동안에만 폴링을 허용한다.
 * SSE 가 돌아오면 `subscribeEventDrivenGate` 가 폴링을 끄고 1회 pull 로 대체한다.
 */
export function shouldAllowErrandAiOfferJsSoftPoll(): boolean {
  if (safeCapacitorIsNativeAppShell()) return false;
  if (isEventDrivenRealtimeLive()) return false;
  return true;
}

export function getErrandAiOfferSoftPollMs(): number {
  return MOBILE_ERRAND_AI_OFFER_SOFT_POLL_MS;
}

/** SSE 연결 상태 변화 — 폴링 arm/disarm · offer 1회 pull */
export function subscribeEventDrivenGate(
  listener: (live: boolean) => void,
): () => void {
  return subscribeRealtimeSseGate((connected) => {
    listener(isRealtimePushEnabled() && connected);
  });
}
