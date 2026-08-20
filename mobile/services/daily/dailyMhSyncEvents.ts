/**
 * 일당 MH 동기화 이벤트 — 다른 메뉴와 공유하지 않음.
 */
import { restoreDailyMatchHistoryListingVisibility } from './dailyMatchHistoryVisibility';
import { queueDailyOriginPatch } from './dailyOriginSyncBridge';
import { safeNotifyJobsListRefresh } from './dailyListRefresh';

export const DAILY_MH_SYNC_EVENT = 'ilkkun-daily-mh-sync';

export type DailyMhSyncDetail = {
  matchHistoryId?: string;
  matchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
};

export function dispatchDailyMhSync(detail: DailyMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  if (!detail.cancelled && detail.matchHistory && typeof detail.matchHistory === 'object') {
    restoreDailyMatchHistoryListingVisibility(detail.matchHistory);
  }
  const origin =
    detail.origin && typeof detail.origin === 'object' ? detail.origin : null;
  if (origin) {
    queueDailyOriginPatch(origin);
    safeNotifyJobsListRefresh('일당', { immediate: true, bustLiveCache: true });
  }
  window.dispatchEvent(new CustomEvent(DAILY_MH_SYNC_EVENT, { detail }));
}

export function subscribeDailyMhSyncDirect(
  handler: (detail: DailyMhSyncDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const d = (e as CustomEvent<DailyMhSyncDetail>).detail;
    if (d && typeof d === 'object') handler(d);
  };
  window.addEventListener(DAILY_MH_SYNC_EVENT, fn);
  return () => window.removeEventListener(DAILY_MH_SYNC_EVENT, fn);
}
