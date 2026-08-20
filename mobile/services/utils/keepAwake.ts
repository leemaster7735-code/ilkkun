/**
 * 화면 꺼짐 방지 — Capacitor Keep Awake + Web Wake Lock API 폴백
 *
 * 심부름 배차·협상 등 `useKeepScreenOnWhileActive` 가 켠 구간에서만 유지.
 * 앱이 보이기만 해도 전역 keep-awake 하면 디스플레이·GPU 가 식지 않아 APK 발열의 원인이 된다.
 *
 * 핵심:
 * - Web Wake Lock 은 탭이 hidden 되면 브라우저가 자동 해제하고 **복귀해도 자동 복원되지 않는다.**
 *   → visibilitychange(visible) 마다 다시 획득해야 화면 유지가 끊기지 않는다.
 * - Capacitor(@capacitor-community/keep-awake) 는 네이티브 폴백.
 * - 여러 화면이 동시에 요청할 수 있으므로 refCount 로 관리(하나 해제해도 다른 요청이 남아있으면 유지).
 * - 실패는 조용히 무시(발열·크래시 원인이 되지 않도록).
 */

let webWakeLock: WakeLockSentinel | null = null;
let refCount = 0;
let visListenerInstalled = false;
let nativeKeepAwakeActive = false;
let acquireInFlight = false;

function isDocVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

async function acquireNow(): Promise<void> {
  if (refCount <= 0 || !isDocVisible() || acquireInFlight) return;
  acquireInFlight = true;
  try {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      if (webWakeLock) return;
      webWakeLock = await navigator.wakeLock.request('screen');
      /** 브라우저가 hidden·전원 정책으로 해제하면 참조를 비워 다음 visible 때 재획득 */
      webWakeLock.addEventListener?.('release', () => {
        webWakeLock = null;
      });
      return;
    }
  } catch {
    webWakeLock = null;
    /* Web Wake Lock 실패 — Capacitor 폴백 */
  } finally {
    acquireInFlight = false;
  }

  try {
    // @ts-expect-error — optional community plugin; wrapped in try/catch
    const { KeepAwake } = await import(/* @vite-ignore */ '@capacitor-community/keep-awake');
    await KeepAwake.keepAwake();
    nativeKeepAwakeActive = true;
  } catch {
    /* 플러그인 미설치 또는 권한 없음 — 무시 */
  }
}

async function releaseNow(): Promise<void> {
  try {
    if (webWakeLock) {
      await webWakeLock.release();
      webWakeLock = null;
    }
  } catch {
    webWakeLock = null;
  }

  if (!nativeKeepAwakeActive) return;
  try {
    // @ts-expect-error — optional community plugin; wrapped in try/catch
    const { KeepAwake } = await import(/* @vite-ignore */ '@capacitor-community/keep-awake');
    await KeepAwake.allowSleep();
  } catch {
    /* ignore */
  } finally {
    nativeKeepAwakeActive = false;
  }
}

function onVisibility(): void {
  if (refCount <= 0) return;
  if (isDocVisible()) {
    void acquireNow();
  } else {
    /** hidden — OS/브라우저가 이미 해제. 상태만 정리해 복귀 시 재획득되게 함 */
    void releaseNow();
  }
}

export async function keepScreenOn(): Promise<void> {
  refCount += 1;
  if (!visListenerInstalled && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);
    visListenerInstalled = true;
  }
  await acquireNow();
}

export async function allowScreenOff(): Promise<void> {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;
  if (visListenerInstalled && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onVisibility);
    visListenerInstalled = false;
  }
  await releaseNow();
}
