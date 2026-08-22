/**
 * Capacitor 알림 권한 + FCM 토큰 발급 → POST /push/register.
 * — PushNotifications.register(): Firebase ready 시
 * — AI ON / 로그인 / 앱 세션 / resume 에서 ensureFcmTokenRegistered() 로 서버 DB 반영 보장
 * — 더미 google-services / getToken 실패 시 회로차단 → 무한 재시도·발열 방지
 */
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { getStoredAccessToken } from '../api/authToken';
import { httpClient } from '../api/httpClient';
import { isNativeFcmEnabled, pushService } from './pushService';
import {
  fetchNativeFcmTokenResult,
  isNativeFirebaseReady,
} from './ilkkunFcmNative';
import {
  dispatchErrandAiFcmWake,
  installErrandAiFcmWakeBridge,
  syncErrandAiFcmWakeFromNative,
  teardownErrandAiFcmWakeBridge,
} from '../errand/errandAiFcmWake';
import {
  teardownLocalNotificationTapRouter,
} from './localNotificationTapRouter';
import {
  isGuinMatchPushData,
  openGuinMatchFromPushData,
} from './guinMatchPushTarget';
import { showErrandAiDebugToast } from '../errand/errandAiRuntimeDebug';

const FCM_TOKEN_KEY = 'ilkkun_fcm_token';
const FCM_REGISTERED_HINT_KEY = 'ilkkun_fcm_registered_hint';
/** 발급 스킵 만료(ms epoch) — 재빌드 전 반복 getToken 차단 */
const FCM_SKIP_UNTIL_KEY = 'ilkkun_fcm_issue_skip_until';
const FCM_SKIP_REASON_KEY = 'ilkkun_fcm_issue_skip_reason';

const TOKEN_WAIT_MS = 6_000;
/** 이미 서버 등록된 토큰 — 이 시간 안이면 getToken/register 재시도 안 함(발열) */
const FRESH_REGISTER_MS = 12 * 60 * 60 * 1000;
/** 연속 실패 이 횟수면 세션+로컬 쿨다운 */
const FAIL_BEFORE_SKIP = 1;
/** 설정 문제(미초기화·더미) 쿨다운 — 재시도로 발열만 남김 */
const CONFIG_SKIP_MS = 12 * 60 * 60 * 1000;
/** 일시 실패(네트워크 등) 쿨다운 */
const TRANSIENT_SKIP_MS = 15 * 60 * 1000;
const TOAST_COOLDOWN_MS = 90_000;

let listenersAttached = false;
let pushListenerHandles: PluginListenerHandle[] = [];
let registerInFlight: Promise<void> | null = null;
let ensureInFlight: Promise<boolean> | null = null;

/** 메모리 회로차단 — resume/GPS/AI 가 동시에 두드려도 즉시 return */
let issuanceBlockedUntil = 0;
let issuanceBlockReason = '';
let consecutiveObtainFails = 0;
let lastSkipLogAt = 0;
let lastFailToastAt = 0;

/** registration 이벤트 대기자 */
let tokenWaiters: Array<(token: string) => void> = [];

function saveLocalFcmToken(token: string): void {
  try {
    if (token) localStorage.setItem(FCM_TOKEN_KEY, token);
    else localStorage.removeItem(FCM_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function getLocalFcmToken(): string | null {
  try {
    return localStorage.getItem(FCM_TOKEN_KEY);
  } catch {
    return null;
  }
}

function readPersistedSkipUntil(): number {
  try {
    const n = Number(localStorage.getItem(FCM_SKIP_UNTIL_KEY) || 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function syncBlockFromStorage(): void {
  const until = readPersistedSkipUntil();
  if (until > Date.now()) {
    issuanceBlockedUntil = Math.max(issuanceBlockedUntil, until);
    try {
      issuanceBlockReason =
        localStorage.getItem(FCM_SKIP_REASON_KEY) || issuanceBlockReason || 'skipped';
    } catch {
      /* ignore */
    }
  }
}

/** FCM 토큰 발급 시도가 회로차단 중이면 true (GPS·resume 호출부용) */
export function isFcmTokenIssuanceSkipped(): boolean {
  syncBlockFromStorage();
  return Date.now() < issuanceBlockedUntil;
}

export function getFcmTokenIssuanceSkipReason(): string {
  syncBlockFromStorage();
  return issuanceBlockReason || '';
}

function markFcmIssuanceSkipped(reason: string, ms: number): void {
  const until = Date.now() + Math.max(60_000, ms);
  issuanceBlockedUntil = until;
  issuanceBlockReason = reason;
  try {
    localStorage.setItem(FCM_SKIP_UNTIL_KEY, String(until));
    localStorage.setItem(FCM_SKIP_REASON_KEY, reason.slice(0, 200));
  } catch {
    /* ignore */
  }
  const now = Date.now();
  if (now - lastSkipLogAt > 30_000) {
    lastSkipLogAt = now;
    console.warn('[fcm] token issuance skipped (circuit open)', {
      reason,
      untilIso: new Date(until).toISOString(),
    });
  }
}

function clearFcmIssuanceSkip(): void {
  issuanceBlockedUntil = 0;
  issuanceBlockReason = '';
  consecutiveObtainFails = 0;
  try {
    localStorage.removeItem(FCM_SKIP_UNTIL_KEY);
    localStorage.removeItem(FCM_SKIP_REASON_KEY);
  } catch {
    /* ignore */
  }
}

/** 유효 Firebase 주입 후 수동 해제 — 또는 쿨다운 만료 시 자동 */
export function resetFcmTokenIssuanceSkip(): void {
  clearFcmIssuanceSkip();
  console.info('[fcm] issuance skip cleared — next ensure may retry');
}

/** 로컬 토큰 + 최근 서버 등록 성공이면 true (AI ON 반복 getToken 방지) */
export function hasFreshFcmRegistration(maxAgeMs = FRESH_REGISTER_MS): boolean {
  const token = getLocalFcmToken();
  if (!token || token.length < 20) return false;
  try {
    const hint = Number(localStorage.getItem(FCM_REGISTERED_HINT_KEY) || 0);
    return Number.isFinite(hint) && hint > 0 && Date.now() - hint < Math.max(60_000, maxAgeMs);
  } catch {
    return false;
  }
}

function maybeFailToast(lines: string[], wantToast: boolean): void {
  if (!wantToast) return;
  const now = Date.now();
  if (now - lastFailToastAt < TOAST_COOLDOWN_MS) return;
  lastFailToastAt = now;
  const msg = lines.join('\n');
  showErrandAiDebugToast(msg, { force: true });
  /** 차단형 알림 제거 — AI ON/resume 시 팝업·웨이크가 발열·UX 방해 */
}

function notifyTokenWaiters(token: string): void {
  const list = tokenWaiters;
  tokenWaiters = [];
  for (const fn of list) {
    try {
      fn(token);
    } catch {
      /* ignore */
    }
  }
}

function waitForRegistrationToken(timeoutMs: number): Promise<string | null> {
  const existing = getLocalFcmToken();
  if (existing && existing.length >= 20) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (token: string | null) => {
      if (settled) return;
      settled = true;
      resolve(token);
    };
    const onToken = (token: string) => finish(token);
    tokenWaiters.push(onToken);
    window.setTimeout(() => {
      tokenWaiters = tokenWaiters.filter((w) => w !== onToken);
      finish(getLocalFcmToken());
    }, Math.max(1_000, timeoutMs));
  });
}

async function postTokenToServer(
  fcmToken: string,
  platform: string,
  opts?: { toast?: boolean },
): Promise<boolean> {
  const session = getStoredAccessToken();
  if (!session || !fcmToken) {
    console.error('[fcm] /push/register skipped — missing session or fcmToken', {
      hasSession: !!session,
      hasToken: !!fcmToken,
    });
    if (opts?.toast) {
      showErrandAiDebugToast(
        '[fcm]\n/push/register skipped\nmissing session or token\nfcmTokens=0',
        { force: true },
      );
    }
    return false;
  }
  try {
    const data = (await httpClient('/push/register', {
      method: 'POST',
      body: JSON.stringify({
        fcmToken,
        platform,
        deviceLabel: Capacitor.getPlatform(),
      }),
      retry: false,
      timeout: 8_000,
    })) as { ok?: boolean; fcmTokens?: number };
    const fcmTokens = Number(data?.fcmTokens);
    const count = Number.isFinite(fcmTokens) && fcmTokens > 0 ? fcmTokens : 1;
    console.info('[fcm] fcmToken registered successfully', {
      platform,
      fcmTokens: count,
      tokenHint: `${fcmToken.slice(0, 12)}…`,
    });
    try {
      localStorage.setItem(FCM_REGISTERED_HINT_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    /** 성공 시 화면 알림 없음 — fcmTokens=1 팝업 금지 */
    return true;
  } catch (e) {
    const status = Number((e as { status?: number })?.status) || 0;
    console.error('[fcm] /push/register FAILED — AI data-only push will not reach this device', {
      status,
      error: e,
    });
    if (opts?.toast) {
      showErrandAiDebugToast(
        `[fcm]\n/push/register FAILED\nfcmTokens=0\nHTTP ${status || '?'}\n${e instanceof Error ? e.message : String(e)}`,
        { force: true },
      );
    }
    return false;
  }
}

async function deleteTokenOnServer(fcmToken: string): Promise<void> {
  if (!fcmToken) return;
  try {
    await httpClient('/push/register', {
      method: 'DELETE',
      body: JSON.stringify({ fcmToken }),
      retry: false,
      timeout: 5_000,
    });
  } catch {
    /* ignore */
  }
}

function openTradeChatFromPushData(data: Record<string, unknown> | undefined): void {
  const target = String(data?.target || 'tradeChat').trim();
  if (target !== 'tradeChat') return;
  try {
    window.dispatchEvent(
      new CustomEvent('ilkkun-open-view', {
        detail: {
          view: 'tradeChat',
          roomKey: String(data?.roomKey || '').trim() || undefined,
          channel: String(data?.channel || '').trim() || undefined,
        },
      }),
    );
  } catch {
    /* ignore */
  }
}

async function handleErrandAiPushData(
  data: Record<string, unknown> | undefined,
  source: 'fcm_foreground' | 'fcm_tap',
): Promise<boolean> {
  return dispatchErrandAiFcmWake(data, source);
}

function showGuinMatchForegroundNotification(
  notification: { title?: string; body?: string },
  data: Record<string, unknown>,
): boolean {
  if (!isGuinMatchPushData(data)) return false;
  const kind = String(data.kind || data.type || '').trim();
  pushService.showLocalNotification({
    title:
      String(notification.title || '').trim() ||
      (kind === 'guin_match_cancelled' ? '구인매칭 취소' : '구인매칭 신청'),
    emoji: kind === 'guin_match_cancelled' ? '⚠️' : '🤝',
    body:
      String(notification.body || '').trim() ||
      (kind === 'guin_match_cancelled'
        ? '상대방이 구인매칭을 취소했습니다.'
        : '새로운 구인매칭 신청이 도착했습니다.'),
    target: 'guinMatch',
  });
  return true;
}

async function attachListenersOnce(): Promise<void> {
  if (listenersAttached) return;
  listenersAttached = true;
  try {
    await installErrandAiFcmWakeBridge();

    const { PushNotifications } = await import('@capacitor/push-notifications');

    pushListenerHandles.push(
      await PushNotifications.addListener('registration', (ev) => {
      const value = String(ev?.value || '').trim();
      if (!value) return;
      saveLocalFcmToken(value);
      notifyTokenWaiters(value);
      console.info('[fcm] PushNotifications registration event', {
        tokenHint: `${value.slice(0, 12)}…`,
      });
      /** 세션 있으면 즉시 서버 등록 (토스트는 ensure 경로에서 중복 방지) */
      if (getStoredAccessToken()) {
        void postTokenToServer(value, Capacitor.getPlatform(), { toast: false }).catch((e) => {
          console.warn('[fcm] register token to server failed', e);
        });
      }
    }),
    );

    pushListenerHandles.push(
      await PushNotifications.addListener('registrationError', (err) => {
      console.warn('[fcm] registrationError', err);
      /** register 실패도 회로차단 — 반복 PushNotifications.register 방지 */
      markFcmIssuanceSkipped(
        `registrationError: ${typeof err === 'object' && err && 'error' in err ? String((err as { error?: string }).error) : String(err)}`,
        CONFIG_SKIP_MS,
      );
    }),
    );

    pushListenerHandles.push(
      await PushNotifications.addListener('pushNotificationReceived', async (notification) => {
      try {
        const data = (notification?.data || {}) as Record<string, unknown>;
        if (await handleErrandAiPushData(data, 'fcm_foreground')) return;
        showGuinMatchForegroundNotification(notification, data);
      } catch (e) {
        console.warn('[fcm] pushNotificationReceived', e);
      }
    }),
    );

    pushListenerHandles.push(
      await PushNotifications.addListener('pushNotificationActionPerformed', async (action) => {
      try {
        const data = (action?.notification?.data || {}) as Record<string, unknown>;
        if (await handleErrandAiPushData(data, 'fcm_tap')) return;
        if (openGuinMatchFromPushData(data)) return;
        openTradeChatFromPushData(data);
      } catch (e) {
        console.warn('[fcm] actionPerformed', e);
      }
    }),
    );
  } catch (e) {
    listenersAttached = false;
    pushListenerHandles = [];
    console.warn('[fcm] attachListenersOnce', e);
  }
}

/** 로그아웃 시 Capacitor Push 리스너 제거 — 재로그인 시 attachListenersOnce 재등록 */
export async function teardownFcmPushListeners(): Promise<void> {
  for (const handle of pushListenerHandles) {
    try {
      await handle.remove();
    } catch {
      /* ignore */
    }
  }
  pushListenerHandles = [];
  listenersAttached = false;
}

function isConfigLevelFcmError(error: string | undefined, firebaseReady: boolean): boolean {
  if (!firebaseReady) return true;
  const e = String(error || '').toLowerCase();
  if (!e) return false;
  return (
    /firebase_not_initialized|service_not_available|invalid.?api.?key|api.?key|unknown.?project|missing.*google.?services|messaging\/|authentication.?failed|unavailable|internal.?error|dummy/i.test(
      e,
    ) || /FIS_AUTH_ERROR|MISSING_INSTANCEID_SERVICE|PHONE_REGISTRATION_ERROR/i.test(e)
  );
}

async function obtainFcmTokenOnce(): Promise<{
  token: string | null;
  firebaseReady: boolean;
  error?: string;
  skipped?: boolean;
}> {
  if (isFcmTokenIssuanceSkipped()) {
    return {
      token: null,
      firebaseReady: false,
      error: issuanceBlockReason || 'circuit_open',
      skipped: true,
    };
  }

  /** 이미 등록된 로컬 토큰이면 Capacitor register·대기 생략 */
  const existing = getLocalFcmToken();
  if (existing && existing.length >= 20 && hasFreshFcmRegistration()) {
    return { token: existing, firebaseReady: true };
  }

  await attachListenersOnce();

  const native = await fetchNativeFcmTokenResult();
  let token = native.token || (existing && existing.length >= 20 ? existing : null);
  if (token) saveLocalFcmToken(token);

  const firebaseReady =
    native.ready === true || (native.ready !== false && (await isNativeFirebaseReady()));

  if (!firebaseReady) {
    return {
      token: token && token.length >= 20 ? token : null,
      firebaseReady: false,
      error: native.error || 'firebase_not_initialized',
    };
  }

  if (!token && isConfigLevelFcmError(native.error, true)) {
    return {
      token: null,
      firebaseReady: true,
      error: native.error || 'getToken_config_failed',
    };
  }

  if (!token || token.length < 20) {
    await pushService.subscribePush('').catch((e) => {
      console.warn('[fcm] subscribePush', e);
    });
    if (isFcmTokenIssuanceSkipped()) {
      return {
        token: null,
        firebaseReady: true,
        error: issuanceBlockReason || 'registrationError',
        skipped: true,
      };
    }
    const waited = await waitForRegistrationToken(TOKEN_WAIT_MS);
    if (waited && waited.length >= 20) {
      token = waited;
      saveLocalFcmToken(token);
    }
    if (!token || token.length < 20) {
      const again = await fetchNativeFcmTokenResult();
      token = again.token || getLocalFcmToken();
      if (!token && again.error) {
        return {
          token: null,
          firebaseReady: true,
          error: again.error,
        };
      }
    }
  }

  if (!token || token.length < 20) {
    token = getLocalFcmToken();
  }

  return {
    token: token && token.length >= 20 ? token : null,
    firebaseReady,
    error: token ? undefined : native.error || 'no_token',
  };
}

/**
 * FCM 토큰 발급 + POST /push/register 보장.
 * 로그인·앱 복귀·AI ON — Native getToken → register(Firebase ready) → 서버 저장.
 * 실패·더미 설정 시 회로차단 후 스킵(무한 재시도 없음).
 * @returns 서버 등록 성공 여부
 */
export async function ensureFcmTokenRegistered(opts?: {
  toast?: boolean;
  reason?: string;
  /** true 이면 회로차단 무시하고 1회 재시도 (수동 진단용) */
  force?: boolean;
}): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  if (!getStoredAccessToken()) {
    console.warn('[fcm] ensureFcmTokenRegistered — no session');
    return false;
  }

  syncBlockFromStorage();
  if (!opts?.force && isFcmTokenIssuanceSkipped()) {
    const now = Date.now();
    if (now - lastSkipLogAt > 30_000) {
      lastSkipLogAt = now;
      console.info('[fcm] ensure skipped — circuit open', {
        reason: opts?.reason || 'ensure',
        block: issuanceBlockReason,
        untilIso: new Date(issuanceBlockedUntil).toISOString(),
      });
    }
    return false;
  }

  /** 이미 fcmTokens≥1 등록됨 — getToken/PushNotifications.register 재호출 금지(발열) */
  if (!opts?.force && hasFreshFcmRegistration()) {
    console.info('[fcm] ensure skipped — fresh registration', { reason: opts?.reason || 'ensure' });
    return true;
  }

  if (ensureInFlight) return ensureInFlight;

  /** ai_on/login/resume 은 팝업 없음 — manual 만 진단 토스트 */
  const wantToast = opts?.toast === true && opts?.reason === 'manual';
  const reason = opts?.reason || 'ensure';

  ensureInFlight = (async () => {
    try {
      await installErrandAiFcmWakeBridge();

      const perm = await pushService.requestPermission().catch(() => 'denied' as const);
      if (perm !== 'granted') {
        console.info('[fcm] permission not granted — cannot register token');
        /** 권한 거부는 설정 오류와 다름 — 짧은 쿨다운만 (사용자가 설정에서 켤 수 있음) */
        markFcmIssuanceSkipped('notification_permission_denied', TRANSIENT_SKIP_MS);
        maybeFailToast(
          ['[fcm]', 'notification permission denied', 'fcmTokens=0', `reason=${reason}`],
          wantToast,
        );
        return false;
      }

      /** force 시 차단 해제 후 1회 */
      if (opts?.force) clearFcmIssuanceSkip();

      const obtained = await obtainFcmTokenOnce();
      let { token, firebaseReady, error } = obtained;

      /** 설정 수준 실패 — 즉시 장시간 스킵 (2차 14초 대기 없음) */
      if (!token && (obtained.skipped || isConfigLevelFcmError(error, firebaseReady) || !firebaseReady)) {
        consecutiveObtainFails += 1;
        markFcmIssuanceSkipped(
          !firebaseReady
            ? 'Firebase 미초기화 — 유효한 google-services.json 재빌드 필요'
            : error || 'getToken_failed_config',
          CONFIG_SKIP_MS,
        );
        maybeFailToast(
          [
            '[fcm]',
            'fcmTokens=0',
            '토큰 발급 스킵(재시도 중지)',
            !firebaseReady
              ? 'Firebase 미초기화 — mobile/secrets/google-services.json 실값 후 재빌드'
              : String(error || 'getToken 실패 — 더미/무효 Firebase 설정 가능'),
            `reason=${reason}`,
          ],
          wantToast,
        );
        return false;
      }

      /** 일시 실패만 1회 짧은 재시도 */
      if (!token && consecutiveObtainFails < FAIL_BEFORE_SKIP) {
        await new Promise<void>((r) => window.setTimeout(r, 600));
        if (isFcmTokenIssuanceSkipped()) return false;
        const second = await obtainFcmTokenOnce();
        token = second.token;
        firebaseReady = second.firebaseReady;
        error = second.error;
        if (!token && (second.skipped || isConfigLevelFcmError(error, firebaseReady) || !firebaseReady)) {
          markFcmIssuanceSkipped(
            error || 'getToken_failed_config',
            CONFIG_SKIP_MS,
          );
          maybeFailToast(
            ['[fcm]', 'fcmTokens=0', '토큰 발급 스킵', String(error || ''), `reason=${reason}`],
            wantToast,
          );
          return false;
        }
      }

      if (!token) {
        consecutiveObtainFails += 1;
        markFcmIssuanceSkipped(
          error || 'no_fcm_token',
          consecutiveObtainFails >= FAIL_BEFORE_SKIP ? CONFIG_SKIP_MS : TRANSIENT_SKIP_MS,
        );
        console.error('[fcm] no FCM token — skip further attempts', {
          reason,
          firebaseReady,
          viteFcm: isNativeFcmEnabled(),
          error,
        });
        maybeFailToast(
          [
            '[fcm]',
            'fcmTokens=0',
            firebaseReady
              ? 'getToken/register 실패 — 재시도 중지(발열 방지)'
              : 'Firebase 미초기화 — 유효 google-services.json 후 재빌드',
            `reason=${reason}`,
          ],
          wantToast,
        );
        return false;
      }

      const ok = await postTokenToServer(token, Capacitor.getPlatform(), {
        toast: wantToast,
      });
      if (ok) {
        clearFcmIssuanceSkip();
        consecutiveObtainFails = 0;
        console.info('[fcm] ensureFcmTokenRegistered OK', {
          reason,
          fcmTokens: 1,
          tokenHint: `${token.slice(0, 12)}…`,
        });
      } else {
        /** 서버 실패는 토큰은 있음 — 짧은 쿨다운만 (발급 루프와 분리) */
        markFcmIssuanceSkipped('push_register_http_failed', TRANSIENT_SKIP_MS);
        maybeFailToast(
          ['[fcm]', '푸시 서버 등록 실패', 'fcmTokens=0', `reason=${reason}`],
          wantToast,
        );
      }
      await syncErrandAiFcmWakeFromNative();
      return ok;
    } catch (e) {
      console.warn('[fcm] ensureFcmTokenRegistered', e);
      markFcmIssuanceSkipped(
        e instanceof Error ? e.message : 'ensure_exception',
        TRANSIENT_SKIP_MS,
      );
      maybeFailToast(
        [
          '[fcm]',
          'fcmTokens=0',
          'ensure failed',
          e instanceof Error ? e.message : String(e),
        ],
        wantToast,
      );
      return false;
    } finally {
      ensureInFlight = null;
    }
  })();

  return ensureInFlight;
}

/**
 * 로그인·세션 복원 후:
 * 1) 알림 권한 동의 창 (항상)
 * 2) FCM register + /push/register
 */
export async function setupFcmAfterLogin(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (!getStoredAccessToken()) return;
  if (isFcmTokenIssuanceSkipped()) {
    console.info('[fcm] setupFcmAfterLogin skipped — circuit open');
    return;
  }
  if (registerInFlight) return registerInFlight;

  registerInFlight = (async () => {
    try {
      await new Promise<void>((r) => window.setTimeout(r, 400));
      if (!getStoredAccessToken()) return;
      await ensureFcmTokenRegistered({ toast: false, reason: 'login' });
    } catch (e) {
      console.warn('[fcm] setupFcmAfterLogin', e);
    } finally {
      registerInFlight = null;
    }
  })();

  return registerInFlight;
}

/** 앱 포그라운드 복귀 — Native pending AI push 소비 + 토큰 재동기화(무토스트·회로 열림 시 스킵) */
export async function syncFcmAfterAppResume(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (!getStoredAccessToken()) return;
  await syncErrandAiFcmWakeFromNative();
  if (isFcmTokenIssuanceSkipped()) return;
  void ensureFcmTokenRegistered({ toast: false, reason: 'resume' });
}

export async function teardownFcmOnLogout(): Promise<void> {
  try {
    const token = getLocalFcmToken();
    if (token) await deleteTokenOnServer(token);
  } catch {
    /* ignore */
  }
  saveLocalFcmToken('');
  try {
    localStorage.removeItem(FCM_REGISTERED_HINT_KEY);
  } catch {
    /* ignore */
  }
  await teardownFcmPushListeners();
  await teardownLocalNotificationTapRouter();
  await teardownErrandAiFcmWakeBridge();
  /** 로그아웃 시 회로는 유지 — 다음 로그인에서 쿨다운 안이면 스킵, 만료면 재시도 */
}
