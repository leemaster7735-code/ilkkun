/**
 * 아르바이트 MH 동기화 이벤트 — 다른 메뉴와 공유하지 않음.
 */
import { restoreAlbaMatchHistoryListingVisibility } from './albaMatchHistoryVisibility';
import { queueAlbaOriginPatch } from './albaOriginSyncBridge';
import { safeNotifyJobsListRefresh } from './albaListRefresh';

export const ALBA_MH_SYNC_EVENT = 'ilkkun-alba-mh-sync';

export type AlbaMhSyncDetail = {
  matchHistoryId?: string;
  matchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
};

export function dispatchAlbaMhSync(detail: AlbaMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  if (!detail.cancelled && detail.matchHistory && typeof detail.matchHistory === 'object') {
    restoreAlbaMatchHistoryListingVisibility(detail.matchHistory);
  }
  const origin =
    detail.origin && typeof detail.origin === 'object' ? detail.origin : null;
  if (origin) {
    queueAlbaOriginPatch(origin);
    safeNotifyJobsListRefresh('아르바이트', { immediate: true, bustLiveCache: true });
  }
  window.dispatchEvent(new CustomEvent(ALBA_MH_SYNC_EVENT, { detail }));
}

export function subscribeAlbaMhSyncDirect(
  handler: (detail: AlbaMhSyncDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const d = (e as CustomEvent<AlbaMhSyncDetail>).detail;
    if (d && typeof d === 'object') handler(d);
  };
  window.addEventListener(ALBA_MH_SYNC_EVENT, fn);
  return () => window.removeEventListener(ALBA_MH_SYNC_EVENT, fn);
}
