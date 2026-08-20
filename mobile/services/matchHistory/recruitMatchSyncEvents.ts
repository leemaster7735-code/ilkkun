/**
 * 플랫폼 MH 동기화 버스 — 메뉴별 가시성·origin patch 는 각 메뉴 dispatch 에서만 수행.
 */
export const RECRUIT_MH_SYNC_EVENT = 'ilkkun-recruit-mh-sync';

export type RecruitMhSyncDetail = {
  matchHistoryId?: string;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
};

export function dispatchRecruitMhSync(detail: RecruitMhSyncDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RECRUIT_MH_SYNC_EVENT, { detail }));
}

export function subscribeRecruitMhSync(
  handler: (detail: RecruitMhSyncDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const fn = (e: Event) => {
    const d = (e as CustomEvent<RecruitMhSyncDetail>).detail;
    if (d && typeof d === 'object') handler(d);
  };
  window.addEventListener(RECRUIT_MH_SYNC_EVENT, fn);
  return () => window.removeEventListener(RECRUIT_MH_SYNC_EVENT, fn);
}
