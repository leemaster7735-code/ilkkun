import type { MenuThreeTabId } from '../mobile/common/menuThreeTabNav';

export type ErrandTabId = MenuThreeTabId;

export const ERRAND_INITIAL_TAB_STORAGE_KEY = 'ilkkun_errand_initial_tab';

export function consumeErrandInitialTab(): ErrandTabId | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = String(sessionStorage.getItem(ERRAND_INITIAL_TAB_STORAGE_KEY) || '').trim();
    sessionStorage.removeItem(ERRAND_INITIAL_TAB_STORAGE_KEY);
    if (raw === 'match' || raw === 'chat' || raw === 'list') return raw;
    return null;
  } catch {
    return null;
  }
}

export function queueErrandInitialTab(tab: ErrandTabId): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(ERRAND_INITIAL_TAB_STORAGE_KEY, tab);
  } catch {
    /* ignore */
  }
}

export const ERRAND_TAB_SWITCH_EVENT = 'ilkkun-errand-tab-switch';

/** 심부름 페이지가 이미 열려 있어도 진행·목록·채팅 탭을 즉시 전환 */
export function dispatchErrandTabSwitch(tab: ErrandTabId): void {
  queueErrandInitialTab(tab);
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(ERRAND_TAB_SWITCH_EVENT, { detail: { tab } }));
  } catch {
    /* ignore */
  }
}

export function subscribeErrandTabSwitch(handler: (tab: ErrandTabId) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const tab = (e as CustomEvent<{ tab?: ErrandTabId }>).detail?.tab;
    if (tab === 'match' || tab === 'chat' || tab === 'list') handler(tab);
  };
  window.addEventListener(ERRAND_TAB_SWITCH_EVENT, fn);
  return () => window.removeEventListener(ERRAND_TAB_SWITCH_EVENT, fn);
}
