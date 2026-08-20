/**
 * 구직 MH 동기화 이벤트 — 다른 메뉴와 공유하지 않음.
 */
import { restoreGujikMatchHistoryListingVisibility } from './gujikMatchHistoryVisibility';
import { queueGujikOriginPatch } from './gujikOriginSyncBridge';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';

export const SEEKER_MH_SYNC_EVENT = 'ilkkun-gujik-mh-sync';

export type GujikMhSyncDetail = {
  matchHistoryId?: string;
  matchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
};

export function dispatchGujikMhSync(detail: GujikMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  if (!detail.cancelled && detail.matchHistory && typeof detail.matchHistory === 'object') {
    restoreGujikMatchHistoryListingVisibility(detail.matchHistory);
  }
  const origin =
    detail.origin && typeof detail.origin === 'object' ? detail.origin : null;
  if (origin) {
    queueGujikOriginPatch(origin);
    safeNotifyJobsListRefresh('구직', { immediate: true, bustLiveCache: true });
  }
  window.dispatchEvent(new CustomEvent(SEEKER_MH_SYNC_EVENT, { detail }));
}

export function subscribeGujikMhSyncDirect(
  handler: (detail: GujikMhSyncDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const d = (e as CustomEvent<GujikMhSyncDetail>).detail;
    if (d && typeof d === 'object') handler(d);
  };
  window.addEventListener(SEEKER_MH_SYNC_EVENT, fn);
  return () => window.removeEventListener(SEEKER_MH_SYNC_EVENT, fn);
}
