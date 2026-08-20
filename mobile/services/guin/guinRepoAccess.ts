/**
 * 구인 전용 repo 진입점 — 목록·MH 캐시는 guin 스코프만 무효화.
 */
export {
  guinRepo,
  invalidateGuinJobsListLiveCache,
  peekGuinPostingsForInstantUI,
} from '../repositories/guinRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { invalidateJobsListLiveCache as invListBase } from '../repositories/jobsListCache';
import {
  invalidateJobsMatchHistoryLiveCache as invMhBase,
  removeJobsMatchHistoryPeekRows as removeMhPeekBase,
  seedJobsMatchHistoryPeekCache as seedMhBase,
  snapshotJobsMatchHistoryPeekCache as snapshotMhBase,
  type Job,
} from '../repositories/jobsRepo';

const MENU_SCOPE = 'guin';
const LIST_CONTEXT = '구인';

/** 구인 목록 캐시만 */
export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

/** 구인 MH 캐시만 */
export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(
  mhRows: ReadonlyArray<Record<string, unknown>>,
): void {
  seedMhBase(mhRows as Job[], MENU_SCOPE);
}

export function snapshotGuinMatchHistoryPeekCache(): Record<string, unknown>[] | null {
  const snap = snapshotMhBase(MENU_SCOPE);
  return snap?.length ? [...snap] : null;
}

export function removeGuinMatchHistoryPeekRows(removeIds: Iterable<string>): void {
  removeMhPeekBase(removeIds, MENU_SCOPE);
}

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
