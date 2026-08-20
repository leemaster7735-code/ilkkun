/**
 * Phase 3+ — Native ErrandAiRiderForegroundService (Kotlin FGS) 브릿지.
 *
 * AI ON 시 OkHttp Native FGS가 `/errand/driver/location` POST 를 전담한다.
 * `isErrandAiNativeRiderOwningLocationPost()` 가 true 이면 JS httpClient POST 를 생략.
 */
import { registerPlugin } from '@capacitor/core';
import { getMobileErrandAiGpsMinMs } from '../../constants/mobileTiming';
import { getApiBaseUrl } from '../api/apiConfig';
import { getStoredAccessToken } from '../api/authToken';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

export type ErrandAiNativeRiderStatus = {
  prefEnabled: boolean;
  serviceRunning: boolean;
};

export type ErrandAiRiderPlugin = {
  startRiderMode(options: {
    apiBaseUrl: string;
    bearerToken: string;
    intervalMs?: number;
  }): Promise<void>;
  stopRiderMode(): Promise<void>;
  getRiderModeStatus(): Promise<ErrandAiNativeRiderStatus>;
  addListener(
    eventName: 'errandAiNativeOffer',
    listenerFunc: (event: Record<string, unknown>) => void,
  ): Promise<{ remove: () => void }>;
};

const ErrandAiRider = registerPlugin<ErrandAiRiderPlugin>('ErrandAiRider');

/** Kotlin FGS offer/active 폴링 → WebView 이벤트 브리지 */
let nativeOfferListenerInstalled = false;
let nativeOfferListenerRemove: (() => void) | null = null;

function dispatchNativeOfferWake(payload: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('ilkkun_errand_dispatch_offer', { detail: payload }),
  );
  window.dispatchEvent(
    new CustomEvent('ilkkun_errand_ai_fcm_wake', {
      detail: { ...payload, source: 'native_offer_poll' },
    }),
  );
}

/** Native Rider FGS offer poll 리스너 — 앱·AI ON 시 1회만 등록 */
export async function attachErrandAiNativeOfferListener(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (nativeOfferListenerInstalled) return;
  nativeOfferListenerInstalled = true;
  try {
    const handle = await ErrandAiRider.addListener('errandAiNativeOffer', (payload) => {
      if (payload && typeof payload === 'object') {
        dispatchNativeOfferWake(payload as Record<string, unknown>);
      }
    });
    nativeOfferListenerRemove = () => {
      handle.remove();
      nativeOfferListenerInstalled = false;
      nativeOfferListenerRemove = null;
    };
  } catch (e) {
    nativeOfferListenerInstalled = false;
    console.warn('[errand-ai-native-rider] native offer listener failed', e);
  }
}

export function detachErrandAiNativeOfferListener(): void {
  if (nativeOfferListenerRemove) {
    nativeOfferListenerRemove();
  }
}

/** Kotlin FGS 가 위치 POST 소유 — JS 중복 POST 차단용 */
let nativeRiderFgsActive = false;

/** FGS 위치 콜백·POST 간격 — Kotlin DEFAULT(50s)와 JS 타이밍 상한 정렬 */
export function getErrandAiNativeRiderIntervalMs(): number {
  return Math.min(60_000, getMobileErrandAiGpsMinMs());
}

export function isErrandAiNativeRiderRunning(): boolean {
  return nativeRiderFgsActive;
}

/** Native Kotlin FGS 가 online 위치 POST 를 담당 중 */
export function isErrandAiNativeRiderOwningLocationPost(): boolean {
  return nativeRiderFgsActive && safeCapacitorIsNativeAppShell();
}

/**
 * Native FGS 활성 시 online 하트비트 JS POST 스킵.
 * AI OFF 시 isOnline:false 오프라인 POST 는 허용(서비스 stop 이후).
 */
export function shouldSkipJsErrandDriverLocationPost(
  isOnline: boolean,
  force = false,
): boolean {
  if (force) return false;
  if (!isErrandAiNativeRiderOwningLocationPost()) return false;
  return isOnline !== false;
}

/** Native FGS 시작 — apiBase·Bearer 는 JS에서 전달 */
export async function startErrandAiNativeRiderMode(opts?: {
  intervalMs?: number;
}): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  const apiBaseUrl = getApiBaseUrl().replace(/\/$/, '');
  const bearerToken = getStoredAccessToken()?.trim() || '';
  if (!apiBaseUrl || !bearerToken) return false;
  const intervalMs = opts?.intervalMs ?? getErrandAiNativeRiderIntervalMs();
  try {
    await attachErrandAiNativeOfferListener();
    await ErrandAiRider.startRiderMode({ apiBaseUrl, bearerToken, intervalMs });
    nativeRiderFgsActive = true;
    return true;
  } catch (e) {
    nativeRiderFgsActive = false;
    console.warn('[errand-ai-native-rider] startRiderMode failed', e);
    return false;
  }
}

export async function stopErrandAiNativeRiderMode(): Promise<void> {
  nativeRiderFgsActive = false;
  /** offer 리스너는 FCM 브리지·sticky FGS 재시작을 위해 유지 */
  if (!safeCapacitorIsNativeAppShell()) return;
  try {
    await ErrandAiRider.stopRiderMode();
  } catch (e) {
    console.warn('[errand-ai-native-rider] stopRiderMode failed', e);
  }
}

/** 네이티브 prefs·FGS 실행 여부 — 콜드 스타트 감사용 */
export async function getErrandAiNativeRiderStatus(): Promise<ErrandAiNativeRiderStatus> {
  if (!safeCapacitorIsNativeAppShell()) {
    return { prefEnabled: false, serviceRunning: false };
  }
  const raw = await ErrandAiRider.getRiderModeStatus();
  return {
    prefEnabled: Boolean(raw?.prefEnabled),
    serviceRunning: Boolean(raw?.serviceRunning),
  };
}
