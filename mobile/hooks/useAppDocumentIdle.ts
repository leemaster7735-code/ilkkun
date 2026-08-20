import { useSyncExternalStore } from 'react';

/** 단일 MutationObserver — AdBanner·Radar 등 다중 구독 시 observer 누적 방지 */
let idleSnapshot = false;
const idleSubscribers = new Set<() => void>();
let idleObserver: MutationObserver | null = null;
let idleObserverInstalled = false;

function recomputeIdleSnapshot(): void {
  if (typeof document === 'undefined') {
    idleSnapshot = false;
    return;
  }
  if (document.visibilityState !== 'visible') {
    idleSnapshot = true;
    return;
  }
  idleSnapshot =
    document.documentElement.hasAttribute('data-app-idle') ||
    document.documentElement.hasAttribute('data-doc-hidden');
}

function notifyIdleSubscribers(): void {
  recomputeIdleSnapshot();
  for (const fn of idleSubscribers) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}

function installIdleObserver(): void {
  if (idleObserverInstalled || typeof document === 'undefined') return;
  idleObserverInstalled = true;
  recomputeIdleSnapshot();
  idleObserver = new MutationObserver(() => notifyIdleSubscribers());
  idleObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-app-idle', 'data-doc-hidden'],
  });
  document.addEventListener('visibilitychange', notifyIdleSubscribers);
}

function subscribe(onStoreChange: () => void): () => void {
  idleSubscribers.add(onStoreChange);
  if (idleSubscribers.size === 1) {
    installIdleObserver();
  }
  return () => {
    idleSubscribers.delete(onStoreChange);
    if (idleSubscribers.size === 0 && idleObserverInstalled) {
      idleObserver?.disconnect();
      idleObserver = null;
      document.removeEventListener('visibilitychange', notifyIdleSubscribers);
      idleObserverInstalled = false;
    }
  };
}

function getSnapshot(): boolean {
  return idleSnapshot;
}

function getServerSnapshot(): boolean {
  return false;
}

/** 탭 숨김·data-app-idle — 장식 애니메이션·캐러셀 정지 게이트 */
export function useAppDocumentIdle(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
