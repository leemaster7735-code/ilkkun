/**
 * 심부름 AI — 위치 전송 (Phase 3+ Native Rider FGS 우선).
 *
 * Android Native: `ErrandAiRiderForegroundService` (OkHttp POST, JS 브릿지 없음).
 * Web / Native 폴백: `postErrandDriverLocation` (httpClient).
 * Legacy `@capacitor-community/background-geolocation` — Native Rider 시작 실패 시만.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getMobileErrandAiGpsMinMs } from '../../constants/mobileTiming';
import { getApiBaseUrl } from '../api/apiConfig';
import { getStoredAccessToken, notifyAuthSessionStale } from '../api/authToken';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { getBatterySaverMultiplier } from '../utils/batterySaverStore';
import {
  ensureAppForegroundListeners,
  isAppForeground,
  subscribeAppForeground,
} from '../realtime/appForegroundState';
import { readLastErrandAiGps, rememberErrandAiGps } from './errandAiLastGps';
import { postErrandDriverLocation } from './errandDispatchApi';
import {
  getErrandAiNativeRiderIntervalMs,
  isErrandAiNativeRiderOwningLocationPost,
  isErrandAiNativeRiderRunning,
  startErrandAiNativeRiderMode,
  stopErrandAiNativeRiderMode,
} from './errandAiNativeRider';
import {
  readErrandAiSession,
  sessionOnDisable,
  writeErrandAiSession,
} from './errandAiAutoDispatchSession';
import { setErrandAiRuntimeState } from './errandAiAutoDispatchRuntime';
import {
  formatGpsDebugToast,
  showErrandAiDebugToast,
} from './errandAiRuntimeDebug';

export type ErrandAiLatLng = { lat: number; lng: number };

export const ERRAND_AI_FGS_NOTIFICATION_TITLE = '심부름 AI 배차 대기 중';
export const ERRAND_AI_FGS_NOTIFICATION_MESSAGE =
  '위치를 전송해 주변 심부름 배차를 받고 있습니다.';

/** Native location POST — 무한 대기 금지 (발열·먹통 방지) */
const DRIVER_LOCATION_POST_TIMEOUT_MS = 5_000;

type BackgroundLocation = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  bearing?: number;
  speed?: number;
  time?: number;
};

type BackgroundGeolocationError = {
  code?: string;
  message?: string;
};

interface BackgroundGeolocationPlugin {
  addWatcher(
    options: Record<string, unknown>,
    callback: (location: BackgroundLocation | null, error?: BackgroundGeolocationError) => void,
  ): Promise<string>;
  removeWatcher(options: { id: string }): Promise<void>;
  openSettings(): Promise<void>;
}

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

const WATCHER_ID_KEY = 'ilkkun_errand_ai_bg_geo_watcher';

let watcherId: string | null = null;
let lastReportMs = 0;
let startInFlight: Promise<void> | null = null;
let stopInFlight: Promise<void> | null = null;
/** 401/403/500 등 비정상 POST 후 위치 전송·FGS 완전 중단 */
let gpsAbortLatched = false;
/** CapacitorHttp 중복 스택 방지 */
let locationPostInFlight = false;
/** 첫 POST 결과 토스트는 성공/실패 모두 강제 */
let firstLocationPostPending = true;
/** 마지막 서버 전송 좌표 — 이동 미달이면 POST 스킵(센서 콜백 thrash 차단) */
let lastPostedPos: ErrandAiLatLng | null = null;
/** fcmTokens=0 시 FCM 재등록 1회만 (회로차단 시 스킵) */
let fcmReregisterAfterLocationAttempted = false;
/** fcmTokens=0 진단 토스트는 세션당 1회 — 매 GPS POST 강제 토스트로 발열 방지 */
let fcmZeroToastShown = false;
/**
 * 정지 시 FGS distanceFilter 콜백이 안 와도 서버 신선도를 유지하는
 * 캐시 좌표 재POST 심박. 센서 재수집·WebView GPS 금지.
 * 포그라운드: ~50–80s / 백그라운드: ~100–150s (JS interval — 센서 아님).
 */
let freshnessHeartbeatId: ReturnType<typeof setInterval> | null = null;
let freshnessFgUnsub: (() => void) | null = null;

function withHardTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const tid = setTimeout(() => {
      reject(Object.assign(new Error(label), { name: 'TimeoutError' }));
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(tid);
        resolve(v);
      },
      (e) => {
        clearTimeout(tid);
        reject(e);
      },
    );
  });
}

function classifyLocationPostError(e: unknown): {
  statusLabel: string;
  abortHttp: boolean;
  httpStatus: number;
} {
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name?: string }).name) : '';
  const msg = e instanceof Error ? e.message : String(e || '');
  const combined = `${name} ${msg}`;
  if (/timeout|aborterror|timed?\s*out/i.test(combined)) {
    return { statusLabel: 'Timeout', abortHttp: false, httpStatus: 0 };
  }
  if (/network|failed to fetch|unable to resolve|unknownhost|connection|ssl|cleartext/i.test(combined)) {
    return { statusLabel: 'Network Error', abortHttp: false, httpStatus: 0 };
  }
  const status = Number((e as { status?: number })?.status) || 0;
  if (status > 0) {
    return {
      statusLabel: String(status),
      abortHttp: status === 401 || status === 403 || status >= 500 || (status >= 400 && status < 500),
      httpStatus: status,
    };
  }
  return { statusLabel: msg.slice(0, 80) || 'Network Error', abortHttp: false, httpStatus: 0 };
}

/** 네트워크/Timeout 연속 실패 시 POST 간격 백오프 */
let consecutiveLocationPostFails = 0;

function reportMinIntervalMs(): number {
  /** 서버 MAX_AGE(5분)보다 짧게 — 이중 절전 배수 floor 제거 */
  const base = getMobileErrandAiGpsMinMs();
  if (consecutiveLocationPostFails <= 0) return base;
  const backoff = Math.min(
    180_000,
    base * Math.min(4, 1 + consecutiveLocationPostFails),
  );
  return Math.max(base, backoff);
}

function distanceFilterM(): number {
  /** 정지·저속 시 GPS 칩 깨우기 최소화 — 배민·쿠팡 FGS 스타일 */
  const mult = getBatterySaverMultiplier();
  return mult >= 2 ? 800 : mult >= 1.5 ? 650 : 500;
}

/** 이동 없으면 POST 스킵 — minMs 경과·첫 POST 는 예외 */
const MIN_MOVE_FOR_POST_M = 120;

/** 미터 단위 대략 거리 — POST 스킵용 */
function approxMoveMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = (a.lat - b.lat) * 111_320;
  const dLng = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

function disableAiSessionAfterGpsAbort(): void {
  try {
    const next = sessionOnDisable();
    writeErrandAiSession(next);
    setErrandAiRuntimeState((prev) => ({ ...prev, session: next, proposalJob: null }));
  } catch {
    /* ignore */
  }
}

/**
 * 비 2xx(401/403/500 포함) — 재시도 금지 + FGS 강제 stop + AI OFF.
 * 401/403 만 세션 stale(재로그인) 유도.
 */
async function abortNativeGpsOnHttpFailure(status: number, reason: string): Promise<void> {
  if (gpsAbortLatched) return;
  gpsAbortLatched = true;
  console.error('[errand-ai-native-gps] abort FGS', { status, reason });
  showErrandAiDebugToast(
    `[errand-ai-native-gps]\nFGS 강제 종료\nstatus=${status}\n${reason}`,
    { force: true },
  );
  disableAiSessionAfterGpsAbort();
  if (status === 401 || status === 403) {
    try {
      notifyAuthSessionStale();
    } catch {
      /* ignore */
    }
  }
  try {
    await stopErrandAiNativeGps();
  } catch (e) {
    console.warn('[errand-ai-native-gps] stop after abort', e);
  }
}

async function postDriverLocationNativeAware(
  body: {
    lat: number;
    lng: number;
    isOnline: boolean;
    force?: boolean;
    headingDeg?: number;
    speedMps?: number;
    accuracyM?: number;
  },
): Promise<void> {
  if (gpsAbortLatched) return;
  /** Native Kotlin FGS 가 online POST 전담 — force(ON 직후)는 워밍업 타이머용 1회 허용 */
  if (isErrandAiNativeRiderOwningLocationPost() && body.isOnline !== false && !body.force) return;
  if (locationPostInFlight) return;
  locationPostInFlight = true;

  const apiBase = getApiBaseUrl().replace(/\/$/, '');
  const forceToast = firstLocationPostPending || !!body.force;

  try {
    if (!safeCapacitorIsNativeAppShell()) {
      try {
        const ok = await postErrandDriverLocation(body);
        firstLocationPostPending = false;
        showErrandAiDebugToast(
          formatGpsDebugToast({
            status: ok ? 200 : 'Request Failed',
            ok,
            hasToken: !!getStoredAccessToken(),
            apiBase,
            lat: body.lat,
            lng: body.lng,
          }),
          { force: true },
        );
      } catch (e) {
        const c = classifyLocationPostError(e);
        firstLocationPostPending = false;
        showErrandAiDebugToast(
          formatGpsDebugToast({
            status: c.statusLabel,
            ok: false,
            hasToken: !!getStoredAccessToken(),
            apiBase,
            lat: body.lat,
            lng: body.lng,
            error: e instanceof Error ? e.message : String(e),
          }),
          { force: true },
        );
      }
      return;
    }

    const token = getStoredAccessToken();
    const hasToken = !!token && token.trim().length > 0;
    const tokenHint = hasToken ? `${String(token).slice(0, 12)}…` : '(none)';
    if (!hasToken) {
      firstLocationPostPending = false;
      showErrandAiDebugToast(
        formatGpsDebugToast({
          status: 401,
          ok: false,
          hasToken: false,
          tokenHint,
          apiBase,
        }),
        { force: true },
      );
      await abortNativeGpsOnHttpFailure(401, 'missing Bearer token');
      return;
    }

    try {
      const { CapacitorHttp } = await import('@capacitor/core');
      const payload = {
        lat: body.lat,
        lng: body.lng,
        isOnline: body.isOnline !== false,
        ...(body.force ? { force: true, forceRedispatch: true } : {}),
        ...(body.headingDeg != null ? { headingDeg: body.headingDeg } : {}),
        ...(body.speedMps != null ? { speedMps: body.speedMps } : {}),
        ...(body.accuracyM != null ? { accuracyM: body.accuracyM } : {}),
      };
      const url = `${apiBase}/errand/driver/location`;
      const res = await withHardTimeout(
        CapacitorHttp.post({
          url,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          data: payload,
          connectTimeout: DRIVER_LOCATION_POST_TIMEOUT_MS,
          readTimeout: DRIVER_LOCATION_POST_TIMEOUT_MS,
        }),
        DRIVER_LOCATION_POST_TIMEOUT_MS,
        'Timeout',
      );
      const status = Number(res.status) || 0;
      const ok = status >= 200 && status < 300;
      firstLocationPostPending = false;
      if (ok) consecutiveLocationPostFails = 0;
      else consecutiveLocationPostFails = Math.min(8, consecutiveLocationPostFails + 1);
      const resData =
        res?.data && typeof res.data === 'object' && !Array.isArray(res.data)
          ? (res.data as Record<string, unknown>)
          : null;
      const fcmTokenCount = Number(resData?.fcmTokenCount);
      const aiEligible = resData?.aiEligible === true;
      const aiEnabled = resData?.aiEnabled !== false;
      console.info('[errand-ai-native-gps] POST /errand/driver/location', {
        status,
        ok,
        hasToken: true,
        tokenHint,
        apiBase,
        lat: body.lat,
        lng: body.lng,
        force: !!body.force,
        aiEligible,
        aiEnabled,
        fcmTokenCount: Number.isFinite(fcmTokenCount) ? fcmTokenCount : null,
      });

      const diagParts = [
        ok ? undefined : `HTTP ${status}`,
        ok && Number.isFinite(fcmTokenCount) ? `fcmTokens=${fcmTokenCount}` : '',
        ok ? `aiEligible=${aiEligible}` : '',
        ok && !aiEnabled ? 'AI admin OFF' : '',
        ok && fcmTokenCount === 0 ? 'FCM 미등록 → 푸시 불가' : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const fcmZero = ok && fcmTokenCount === 0;
      const forceFcmZeroToast = fcmZero && !fcmZeroToastShown;
      if (forceFcmZeroToast) fcmZeroToastShown = true;
      showErrandAiDebugToast(
        formatGpsDebugToast({
          status: ok ? 200 : status || 'HTTP Error',
          ok,
          hasToken: true,
          tokenHint,
          apiBase,
          lat: body.lat,
          lng: body.lng,
          error: diagParts || undefined,
        }),
        { force: forceToast || !ok || forceFcmZeroToast },
      );

      if (ok && fcmTokenCount === 0 && !fcmReregisterAfterLocationAttempted) {
        fcmReregisterAfterLocationAttempted = true;
        void import('../notification/fcmRegistration')
          .then((m) => {
            if (m.isFcmTokenIssuanceSkipped()) {
              console.info('[errand-ai-native-gps] FCM re-register skipped — circuit open');
              return false;
            }
            if (m.hasFreshFcmRegistration?.()) {
              console.info('[errand-ai-native-gps] FCM already registered recently — skip');
              return true;
            }
            /** 무토스트·무강제 — AI ON 중 getToken 재발급 발열 방지 */
            return m.ensureFcmTokenRegistered({ toast: false, reason: 'location_fcm0' });
          })
          .catch((e) => console.warn('[errand-ai-native-gps] FCM re-register', e));
      }

      if (!ok) {
        if (status === 401 || status === 403) {
          await abortNativeGpsOnHttpFailure(
            status,
            status === 401 || status === 403
              ? 'auth error — re-login'
              : `HTTP ${status}`,
          );
        } else {
          console.warn('[errand-ai-native-gps] POST failed — FGS 유지(재시도)', {
            status: status || 'HTTP Error',
            fails: consecutiveLocationPostFails,
          });
        }
      }
    } catch (e) {
      const c = classifyLocationPostError(e);
      firstLocationPostPending = false;
      consecutiveLocationPostFails = Math.min(8, consecutiveLocationPostFails + 1);
      console.warn('[errand-ai-native-gps] CapacitorHttp POST failed', {
        statusLabel: c.statusLabel,
        apiBase,
        fails: consecutiveLocationPostFails,
        error: e,
      });
      showErrandAiDebugToast(
        formatGpsDebugToast({
          status: c.statusLabel,
          ok: false,
          hasToken: true,
          tokenHint,
          apiBase,
          lat: body.lat,
          lng: body.lng,
          error: e instanceof Error ? e.message : String(e),
        }),
        { force: true },
      );
      /** Timeout/Network 는 FGS 유지(다음 GPS 틱 재시도). HTTP 401/403/4xx/5xx 만 abort */
      if (c.abortHttp && c.httpStatus > 0) {
        await abortNativeGpsOnHttpFailure(c.httpStatus, `${c.statusLabel} — FGS stopped`);
      }
    }
  } finally {
    locationPostInFlight = false;
  }
}

/** FGS 시작 직후 — 캐시 좌표만 즉시 POST. getCurrentPosition 추가 호출 금지(발열). */
async function kickFirstDriverLocationPost(): Promise<void> {
  if (gpsAbortLatched) return;
  if (lastReportMs > 0) return;
  const cached = readLastErrandAiGps();
  if (!cached) {
    console.info('[errand-ai-native-gps] waiting for FGS location callback (no cache kick)');
    return;
  }
  lastReportMs = Date.now();
  lastPostedPos = cached;
  void postDriverLocationNativeAware({
    lat: cached.lat,
    lng: cached.lng,
    isOnline: true,
    force: true,
  });
}

function clearFreshnessHeartbeat(): void {
  if (freshnessHeartbeatId != null) {
    clearInterval(freshnessHeartbeatId);
    freshnessHeartbeatId = null;
  }
  if (freshnessFgUnsub) {
    freshnessFgUnsub();
    freshnessFgUnsub = null;
  }
}

function freshnessPeriodMs(): number {
  const base = reportMinIntervalMs();
  /** BG: 캐시 POST만 — 센서·FGS 콜백 최소(발열↓), 서버 5분 MAX_AGE 안에 2~3회 */
  if (!isAppForeground()) {
    return Math.min(270_000, Math.max(210_000, base + 30_000));
  }
  return Math.min(210_000, Math.max(180_000, base));
}

function shouldPostLocation(
  pos: ErrandAiLatLng,
  now: number,
  opts: { force?: boolean; isFirst?: boolean },
): boolean {
  if (opts.force || opts.isFirst) return true;
  const minMs = reportMinIntervalMs();
  if (lastReportMs > 0 && now - lastReportMs < minMs) return false;
  if (lastPostedPos && approxMoveMeters(lastPostedPos, pos) < MIN_MOVE_FOR_POST_M) {
    return false;
  }
  return true;
}

function postCachedFreshnessTick(): void {
  if (isErrandAiNativeRiderRunning()) {
    clearFreshnessHeartbeat();
    return;
  }
  if (gpsAbortLatched || !watcherId) {
    clearFreshnessHeartbeat();
    return;
  }
  const cached = readLastErrandAiGps() || lastPostedPos;
  if (!cached) return;
  const now = Date.now();
  if (!shouldPostLocation(cached, now, { force: false, isFirst: lastReportMs <= 0 })) return;
  lastReportMs = now;
  lastPostedPos = cached;
  void postDriverLocationNativeAware({
    lat: cached.lat,
    lng: cached.lng,
    isOnline: true,
    force: false,
  });
}

/**
 * 정지·백그라운드에서도 updated_at 유지 — distanceFilter 콜백 없이도
 * 캐시 lat/lng 만 재전송(센서 깨우기 없음). AI OFF 시 clear.
 */
function armFreshnessHeartbeat(): void {
  clearFreshnessHeartbeat();
  ensureAppForegroundListeners();
  freshnessHeartbeatId = setInterval(postCachedFreshnessTick, freshnessPeriodMs());
  freshnessFgUnsub = subscribeAppForeground(() => {
    /** FG↔BG 전환 시 주기만 재조정 — FGS watcher 는 유지(배민식) */
    if (!watcherId || gpsAbortLatched) return;
    if (freshnessHeartbeatId != null) {
      clearInterval(freshnessHeartbeatId);
      freshnessHeartbeatId = null;
    }
    freshnessHeartbeatId = setInterval(postCachedFreshnessTick, freshnessPeriodMs());
    if (isAppForeground()) postCachedFreshnessTick();
  });
}

function handleNativeLocation(location: BackgroundLocation | null): void {
  if (gpsAbortLatched) return;
  if (!location) return;
  const lat = Number(location.latitude);
  const lng = Number(location.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  const pos: ErrandAiLatLng = { lat, lng };
  rememberErrandAiGps(pos);

  const now = Date.now();
  const isFirst = lastReportMs <= 0;
  if (!shouldPostLocation(pos, now, { force: false, isFirst })) return;

  lastReportMs = now;
  lastPostedPos = pos;
  void postDriverLocationNativeAware({
    lat,
    lng,
    isOnline: true,
    force: isFirst,
    ...(location.accuracy != null ? { accuracyM: Number(location.accuracy) } : {}),
    ...(location.bearing != null ? { headingDeg: Number(location.bearing) } : {}),
    ...(location.speed != null ? { speedMps: Number(location.speed) } : {}),
  });
}

async function captureErrandAiGpsFresh(
  timeoutMs: number,
  maximumAgeMs: number,
): Promise<ErrandAiLatLng | null> {
  if (safeCapacitorIsNativeAppShell()) {
    try {
      const mod: any = await import('@capacitor/geolocation');
      const Geolocation = mod?.Geolocation;
      if (Geolocation?.getCurrentPosition) {
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: timeoutMs,
          maximumAge: maximumAgeMs,
        });
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
      }
    } catch {
      /* fall through */
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        resolve(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
      },
      () => resolve(null),
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: maximumAgeMs,
      },
    );
  });
}

type ReadErrandAiGpsOnceOpts = {
  /** AI ON 직후 — 반경 배차용으로 최신 좌표 우선(실패 시 캐시 폴백) */
  preferFresh?: boolean;
};

/** AI ON — 기본 캐시 우선·고정밀 GPS 금지(발열). FGS가 주 위치 소스 */
export async function readErrandAiGpsOnce(
  timeoutMs = 8_000,
  opts?: ReadErrandAiGpsOnceOpts,
): Promise<ErrandAiLatLng | null> {
  if (opts?.preferFresh) {
    const fresh = await captureErrandAiGpsFresh(timeoutMs, 45_000);
    if (fresh) return fresh;
    const cached = readLastErrandAiGps();
    if (cached) return cached;
    return captureErrandAiGpsFresh(timeoutMs, 300_000);
  }
  const cached = readLastErrandAiGps();
  if (cached) return cached;
  return captureErrandAiGpsFresh(timeoutMs, 300_000);
}

/** Legacy background-geolocation watcher 만 제거 (Native Rider 유지) */
async function stopLegacyBackgroundGeolocationWatcherOnly(): Promise<void> {
  const id = watcherId;
  watcherId = null;
  lastReportMs = 0;
  try {
    localStorage.removeItem(WATCHER_ID_KEY);
  } catch {
    /* ignore */
  }
  if (!id) return;
  try {
    await BackgroundGeolocation.removeWatcher({ id });
  } catch (e) {
    console.warn('[errand-ai-native-gps] removeWatcher', e);
  }
}

/** Native Kotlin Rider FGS — OkHttp 위치 POST */
async function startNativeRiderForegroundService(): Promise<boolean> {
  clearFreshnessHeartbeat();
  await stopLegacyBackgroundGeolocationWatcherOnly();

  gpsAbortLatched = false;
  lastReportMs = 0;
  lastPostedPos = null;
  firstLocationPostPending = true;
  fcmReregisterAfterLocationAttempted = false;
  fcmZeroToastShown = false;

  const token = getStoredAccessToken();
  const hasToken = !!token && token.trim().length > 0;
  const apiBase = getApiBaseUrl().replace(/\/$/, '');
  showErrandAiDebugToast(
    formatGpsDebugToast({
      status: '(pending Native Rider FGS)',
      ok: false,
      hasToken,
      tokenHint: hasToken ? `${String(token).slice(0, 12)}…` : '(none)',
      apiBase,
      error: 'ErrandAiRider FGS start',
    }),
    { force: true },
  );
  if (!hasToken) {
    await abortNativeGpsOnHttpFailure(401, 'missing Bearer token at Native Rider start');
    return false;
  }

  const ok = await startErrandAiNativeRiderMode({
    intervalMs: getErrandAiNativeRiderIntervalMs(),
  });
  if (!ok) {
    console.warn('[errand-ai-native-gps] Native Rider FGS start failed — legacy fallback');
    return false;
  }
  /** ON 직후 서버 online·10초 워밍업 — Native FGS 첫 GPS(30s+) 전에 캐시 좌표 1회 POST */
  void kickFirstDriverLocationPost();
  firstLocationPostPending = false;
  console.info('[errand-ai-native-gps] Native Rider FGS active — JS location POST disabled');
  return true;
}

/** Legacy `@capacitor-community/background-geolocation` FGS */
async function startLegacyBackgroundGeolocationWatcher(): Promise<void> {
  clearFreshnessHeartbeat();
  await stopLegacyBackgroundGeolocationWatcherOnly();

  gpsAbortLatched = false;
  lastReportMs = 0;
  lastPostedPos = null;
  firstLocationPostPending = true;
  fcmReregisterAfterLocationAttempted = false;
  fcmZeroToastShown = false;

  const token = getStoredAccessToken();
  const hasToken = !!token && token.trim().length > 0;
  const apiBase = getApiBaseUrl().replace(/\/$/, '');
  showErrandAiDebugToast(
    formatGpsDebugToast({
      status: '(pending legacy FGS)',
      ok: false,
      hasToken,
      tokenHint: hasToken ? `${String(token).slice(0, 12)}…` : '(none)',
      apiBase,
      error: 'legacy background-geolocation start',
    }),
    { force: true },
  );
  if (!hasToken) {
    await abortNativeGpsOnHttpFailure(401, 'missing Bearer token at legacy FGS start');
    return;
  }

  const id = await BackgroundGeolocation.addWatcher(
    {
      backgroundTitle: ERRAND_AI_FGS_NOTIFICATION_TITLE,
      backgroundMessage: ERRAND_AI_FGS_NOTIFICATION_MESSAGE,
      requestPermissions: false,
      stale: true,
      distanceFilter: distanceFilterM(),
    },
    (location, error) => {
      if (error) {
        if (error.code === 'NOT_AUTHORIZED') {
          console.warn('[errand-ai-native-gps] location not authorized');
          showErrandAiDebugToast(
            formatGpsDebugToast({
              status: 'NOT_AUTHORIZED',
              ok: false,
              hasToken: true,
              apiBase,
              error: 'location permission denied for FGS',
            }),
            { force: true },
          );
        } else {
          console.warn('[errand-ai-native-gps]', error);
        }
        return;
      }
      handleNativeLocation(location);
    },
  );
  watcherId = id;
  try {
    localStorage.setItem(WATCHER_ID_KEY, id);
  } catch {
    /* ignore */
  }

  void kickFirstDriverLocationPost();
  armFreshnessHeartbeat();
}

/** AI ON — Native Rider FGS 우선, Web은 httpClient·heartbeat */
export async function startErrandAiNativeGps(): Promise<void> {
  if (startInFlight) return startInFlight;
  startInFlight = (async () => {
    if (stopInFlight) {
      try {
        await stopInFlight;
      } catch {
        /* ignore */
      }
    }
    if (!safeCapacitorIsNativeAppShell()) return;

    if (isErrandAiNativeRiderRunning()) return;

    if (watcherId) {
      if (!isErrandAiNativeRiderRunning()) armFreshnessHeartbeat();
      return;
    }

    const nativeOk = await startNativeRiderForegroundService();
    if (nativeOk) return;

    await startLegacyBackgroundGeolocationWatcher();
  })().finally(() => {
    startInFlight = null;
  });
  return startInFlight;
}

/** Native FGS / legacy watcher 중지 — AI OFF 시 */
export async function stopErrandAiNativeGps(): Promise<void> {
  if (stopInFlight) return stopInFlight;
  stopInFlight = (async () => {
    if (startInFlight) {
      try {
        await startInFlight;
      } catch {
        /* ignore */
      }
    }
    clearFreshnessHeartbeat();
    await stopErrandAiNativeRiderMode();
    await stopLegacyBackgroundGeolocationWatcherOnly();
  })().finally(() => {
    stopInFlight = null;
  });
  return stopInFlight;
}

export function isErrandAiNativeGpsRunning(): boolean {
  return isErrandAiNativeRiderRunning() || watcherId != null;
}

/** AI ON 세션과 Native FGS 동기화 — remount 시 유지 */
export async function syncErrandAiNativeGpsWithSession(enabled: boolean): Promise<void> {
  if (!enabled) {
    await stopErrandAiNativeGps();
    return;
  }
  /** 사용자가 다시 ON — 이전 HTTP abort 래치 해제 */
  gpsAbortLatched = false;
  if (!safeCapacitorIsNativeAppShell()) return;
  if (isErrandAiNativeGpsRunning()) {
    if (!isErrandAiNativeRiderRunning() && watcherId) {
      armFreshnessHeartbeat();
    }
    return;
  }
  await startErrandAiNativeGps();
}

export function errandAiNativeGpsPlatformLabel(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return 'web';
  }
}
