import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

type ForegroundListener = (foreground: boolean) => void;

function readDomForeground(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
}

let foreground = readDomForeground();
const listeners = new Set<ForegroundListener>();
let installed = false;
let nativeListenerRemove: (() => void) | undefined;

function emitForeground(next: boolean): void {
  if (foreground === next) return;
  foreground = next;
  for (const listener of Array.from(listeners)) {
    try {
      listener(next);
    } catch {
      /* ignore */
    }
  }
}

/** WebView·네이티브 APK 공통 — 앱이 사용자에게 보이는(활성) 상태인지 */
export function isAppForeground(): boolean {
  return foreground;
}

export function subscribeAppForeground(listener: ForegroundListener): () => void {
  ensureAppForegroundListeners();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function onWindowFocusForeground(): void {
  emitForeground(true);
}

function onWindowBlurForeground(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    emitForeground(false);
  }
}

function syncForegroundFromDom(): void {
  emitForeground(readDomForeground());
}

/**
 * document.visibility + Capacitor App.appStateChange.
 * APK WebView 에서 visibility 만으로는 백그라운드 전환이 늦거나 누락될 수 있다.
 */
export function ensureAppForegroundListeners(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  document.addEventListener('visibilitychange', syncForegroundFromDom);
  window.addEventListener('focus', onWindowFocusForeground);
  window.addEventListener('blur', onWindowBlurForeground);

  if (safeCapacitorIsNativeAppShell()) {
    void (async () => {
      try {
        const { App } = await import('@capacitor/app');
        const state = await App.getState();
        emitForeground(state.isActive);
        const sub = await App.addListener('appStateChange', ({ isActive }) => {
          emitForeground(isActive);
        });
        nativeListenerRemove = () => {
          void sub.remove();
        };
      } catch {
        syncForegroundFromDom();
      }
    })();
  } else {
    syncForegroundFromDom();
  }
}

/** 테스트·HMR — 리스너 재설치 시 사용 */
export function resetAppForegroundStateForTests(): void {
  nativeListenerRemove?.();
  nativeListenerRemove = undefined;
  if (typeof window !== 'undefined') {
    document.removeEventListener('visibilitychange', syncForegroundFromDom);
    window.removeEventListener('focus', onWindowFocusForeground);
    window.removeEventListener('blur', onWindowBlurForeground);
  }
  installed = false;
  listeners.clear();
  foreground = readDomForeground();
}
