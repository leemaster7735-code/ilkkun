/**
 * Phase 2 — AI 배차 FCM 통합 워크플로.
 * Native fullScreenIntent · Capacitor Push · 탭 진입을 하나의 Overlay 주입 경로로 연결한다.
 */
import { registerPlugin } from '@capacitor/core';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { attachErrandAiNativeOfferListener } from './errandAiNativeRider';
import {
  formatFcmDebugToast,
  showErrandAiDebugToast,
} from './errandAiRuntimeDebug';
import {
  isErrandAiProposalPush,
  openErrandAiProposalFromPush,
} from './errandAiProposalPush';

export type ErrandAiFcmWakeSource = 'fcm_foreground' | 'fcm_tap' | 'native_wake' | 'native_consume';

export type ErrandAiFcmWakeDetail = Record<string, unknown> & {
  source?: ErrandAiFcmWakeSource;
};

type ErrandAiPushWakePlugin = {
  consumePendingPush(): Promise<{ consumed?: boolean; data?: Record<string, unknown> }>;
  addListener(
    eventName: 'errandAiPushWake',
    listenerFunc: (event: { data?: Record<string, unknown> }) => void,
  ): Promise<{ remove: () => void }>;
};

const ErrandAiPushWake = registerPlugin<ErrandAiPushWakePlugin>('ErrandAiPushWake');

const DEDUPE_MS = 12_000;
const CONSUME_RETRY_MS = [150, 400, 800, 1_500, 2_500, 4_000] as const;

let lastWakeKey = '';
let lastWakeAt = 0;
let bridgeInstalled = false;
let wakeListenerRemove: (() => void) | null = null;
let consumeRetryRunning = false;

function wakeDedupeKey(data: Record<string, unknown>): string {
  return [
    String(data.listingId || data.jobId || data.originId || ''),
    String(data.offerId || ''),
    String(data.type || data.kind || data.target || ''),
  ].join('|');
}

function shouldSkipDuplicateWake(data: Record<string, unknown>): boolean {
  const key = wakeDedupeKey(data);
  if (!key.replace(/\|/g, '').trim()) return false;
  const now = Date.now();
  return key === lastWakeKey && now - lastWakeAt < DEDUPE_MS;
}

function markWakeConsumed(data: Record<string, unknown>): void {
  const key = wakeDedupeKey(data);
  if (!key.replace(/\|/g, '').trim()) return;
  lastWakeKey = key;
  lastWakeAt = Date.now();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** WebView 번들·DOM 준비 — cold start Race Condition 완화 */
async function waitForWebViewReady(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') return;
  await new Promise<void>((resolve) => {
    window.addEventListener('load', () => resolve(), { once: true });
  });
}

/** Capacitor 브리지 idle — plugin.load() 이후 JS consume 재시도 */
async function waitForCapacitorBridge(): Promise<void> {
  await sleep(0);
  if (typeof window !== 'undefined' && (window as unknown as { Capacitor?: unknown }).Capacitor) {
    await sleep(120);
  }
}

/** Overlay 주입 + `ilkkun_errand_ai_fcm_wake` (offer pull 트리거) */
export async function dispatchErrandAiFcmWake(
  data: Record<string, unknown> | undefined,
  source: ErrandAiFcmWakeSource,
): Promise<boolean> {
  if (!data) {
    showErrandAiDebugToast(`[errand-ai-fcm]\nsource=${source}\nopened=false\nreason=empty data`, {
      force: true,
    });
    return false;
  }
  if (!isErrandAiProposalPush(data)) {
    showErrandAiDebugToast(
      formatFcmDebugToast({
        source,
        opened: false,
        offerId: data.offerId,
        listingId: data.listingId || data.jobId || data.originId,
      }) + `\ntype=${String(data.type || data.kind || data.target || '(unknown)')}\nreason=not AI proposal`,
      { force: true },
    );
    return false;
  }
  if (shouldSkipDuplicateWake(data)) return true;

  const detail: ErrandAiFcmWakeDetail = { ...data, source };
  const opened = await openErrandAiProposalFromPush(data);
  showErrandAiDebugToast(
    formatFcmDebugToast({
      source,
      opened,
      offerId: detail.offerId,
      listingId: detail.listingId || detail.jobId || detail.originId,
    }),
    { force: true },
  );
  if (!opened) {
    console.warn('[errand-ai-fcm] wake open failed — still notify Host to pull', {
      source,
      offerId: detail.offerId,
    });
    /** open 실패해도 Host soft-pull 이 돌도록 이벤트는 항상 보냄 */
    try {
      window.dispatchEvent(new CustomEvent('ilkkun_errand_ai_fcm_wake', { detail }));
    } catch {
      /* ignore */
    }
    return false;
  }
  markWakeConsumed(data);
  try {
    window.dispatchEvent(new CustomEvent('ilkkun_errand_ai_fcm_wake', { detail }));
  } catch {
    /* ignore */
  }
  console.info('[errand-ai-fcm] dispatch wake', { source, opened: true, offerId: detail.offerId });
  return true;
}

export async function consumeNativeErrandAiPushWake(): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  try {
    const res = await ErrandAiPushWake.consumePendingPush();
    if (!res?.consumed || !res.data) return false;
    return dispatchErrandAiFcmWake(res.data, 'native_consume');
  } catch (e) {
    console.warn('[errand-ai-fcm] consumePendingPush', e);
    return false;
  }
}

/**
 * pending payload — WebView 로드·리스너 설치 후 재시도.
 * consume 직후 open 실패해도 동일 payload 를 루프 내 재시도(Prefs 는 1회만 소비).
 */
export async function consumeNativeErrandAiPushWakeWithRetry(): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  if (consumeRetryRunning) return false;
  consumeRetryRunning = true;
  let cached: Record<string, unknown> | null = null;
  try {
    await waitForWebViewReady();
    await waitForCapacitorBridge();
    for (const delayMs of CONSUME_RETRY_MS) {
      if (delayMs > 0) await sleep(delayMs);
      if (!cached) {
        try {
          const res = await ErrandAiPushWake.consumePendingPush();
          if (res?.consumed && res.data) cached = res.data;
        } catch (e) {
          console.warn('[errand-ai-fcm] consumePendingPush', e);
        }
      }
      if (!cached) continue;
      if (await dispatchErrandAiFcmWake(cached, 'native_consume')) return true;
    }
    if (cached) {
      console.warn('[errand-ai-fcm] wake retries exhausted — offer/job not ready', {
        listingId: cached.listingId || cached.jobId,
        offerId: cached.offerId,
      });
    }
    return false;
  } finally {
    consumeRetryRunning = false;
  }
}

/** 로그인·앱 기동·Native wake 이벤트 리스너 설치 */
export async function installErrandAiFcmWakeBridge(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (bridgeInstalled) {
    void consumeNativeErrandAiPushWakeWithRetry();
    return;
  }
  bridgeInstalled = true;
  void attachErrandAiNativeOfferListener();

  try {
    const sub = await ErrandAiPushWake.addListener('errandAiPushWake', (event) => {
      const payload = (event?.data || {}) as Record<string, unknown>;
      void dispatchErrandAiFcmWake(payload, 'native_wake');
    });
    wakeListenerRemove = () => {
      void sub.remove();
    };
  } catch (e) {
    bridgeInstalled = false;
    console.warn('[errand-ai-fcm] native wake bridge', e);
    return;
  }

  void consumeNativeErrandAiPushWakeWithRetry();
}

/** 로그아웃 — Native wake 리스너 제거 */
export async function teardownErrandAiFcmWakeBridge(): Promise<void> {
  if (wakeListenerRemove) {
    try {
      wakeListenerRemove();
    } catch {
      /* ignore */
    }
    wakeListenerRemove = null;
  }
  bridgeInstalled = false;
}

/** 포그라운드 복귀·콜드 스타트 — pending Native payload 소비 */
export async function syncErrandAiFcmWakeFromNative(): Promise<void> {
  await consumeNativeErrandAiPushWakeWithRetry();
}
