/**
 *  MH ȭ ̺Ʈ ? ٸ ޴  .
 */
import { guinMhPairRowIds } from './guinMhRows';
import { restoreGuinMatchHistoryListingVisibility } from './guinMatchHistoryVisibility';
import { queueGuinOriginPatch } from './guinOriginSyncBridge';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import { removeGuinMatchHistoryPeekRows, seedJobsMatchHistoryPeekCache } from './guinRepoAccess';

export const GUIN_MH_SYNC_EVENT = 'ilkkun-guin-mh-sync';

/** 홈 등 구인 화면이 꺼져 있을 때 등록자를 구인매칭 탭으로 연다 */
export const GUIN_OPEN_MATCH_EVENT = 'ilkkun-open-guin-match';
export const GUIN_PENDING_MATCH_TAB_KEY = 'ilkkun_guin_pending_match_tab';

export type GuinMhSyncDetail = {
  matchHistoryId?: string;
  matchHistory?: Record<string, unknown>;
  /** 등록자 mirror (__own) — confirm SSE */
  ownerMatchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
  /** 예: guin.match-confirm — 탭 전환 판별 */
  reason?: string;
};

export function isGuinMatchConfirmSync(detail: GuinMhSyncDetail | null | undefined): boolean {
  if (!detail || detail.cancelled) return false;
  const reason = String(detail.reason || '');
  if (/match-cancel/i.test(reason)) return false;
  return /match-confirm/i.test(reason);
}

export function requestOpenGuinMatchPage(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(GUIN_PENDING_MATCH_TAB_KEY, '1');
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(GUIN_OPEN_MATCH_EVENT));
}

export function consumeGuinPendingMatchTab(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(GUIN_PENDING_MATCH_TAB_KEY) !== '1') return false;
    sessionStorage.removeItem(GUIN_PENDING_MATCH_TAB_KEY);
    return true;
  } catch {
    return false;
  }
}

export function dispatchGuinMhSync(detail: GuinMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  if (detail.cancelled) {
    const purgeIds = [
      ...(detail.matchHistoryIdsToRemove || []),
      ...(detail.matchHistoryId ? [detail.matchHistoryId] : []),
    ]
      .flatMap((id) => guinMhPairRowIds(String(id || '')))
      .filter(Boolean);
    if (purgeIds.length) removeGuinMatchHistoryPeekRows(purgeIds);
  }
  if (!detail.cancelled && detail.matchHistory && typeof detail.matchHistory === 'object') {
    restoreGuinMatchHistoryListingVisibility(detail.matchHistory);
  }
  if (!detail.cancelled && detail.ownerMatchHistory && typeof detail.ownerMatchHistory === 'object') {
    restoreGuinMatchHistoryListingVisibility(detail.ownerMatchHistory);
  }
  if (!detail.cancelled) {
    const peek: Record<string, unknown>[] = [];
    if (detail.matchHistory && typeof detail.matchHistory === 'object') {
      peek.push({ ...detail.matchHistory, isMatchHistory: true });
    }
    if (detail.ownerMatchHistory && typeof detail.ownerMatchHistory === 'object') {
      peek.push({ ...detail.ownerMatchHistory, isMatchHistory: true });
    }
    if (peek.length) seedJobsMatchHistoryPeekCache(peek);
  }
  const origin =
    detail.origin && typeof detail.origin === 'object' ? detail.origin : null;
  if (origin) {
    queueGuinOriginPatch(origin);
    safeNotifyJobsListRefresh('구인', { immediate: true, bustLiveCache: true });
  }
  window.dispatchEvent(new CustomEvent(GUIN_MH_SYNC_EVENT, { detail }));
  if (isGuinMatchConfirmSync(detail)) {
    requestOpenGuinMatchPage();
  }
}

export function subscribeGuinMhSyncDirect(
  handler: (detail: GuinMhSyncDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const d = (e as CustomEvent<GuinMhSyncDetail>).detail;
    if (d && typeof d === 'object') handler(d);
  };
  window.addEventListener(GUIN_MH_SYNC_EVENT, fn);
  return () => window.removeEventListener(GUIN_MH_SYNC_EVENT, fn);
}
