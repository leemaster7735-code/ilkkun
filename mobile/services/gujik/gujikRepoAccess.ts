/** 구직 전용 repo 진입점 — 목록·MH 캐시는 gujik 스코프만 */
export {
  gujikRepo,
  invalidateGujikJobsListLiveCache,
  peekGujikSeekersForInstantUI,
} from '../repositories/gujikRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { invalidateJobsListLiveCache as invListBase } from '../repositories/jobsListCache';
import {
  invalidateJobsMatchHistoryLiveCache as invMhBase,
  seedJobsMatchHistoryPeekCache as seedMhBase,
  snapshotJobsMatchHistoryPeekCache as snapshotMhBase,
  type Job,
} from '../repositories/jobsRepo';

const MENU_SCOPE = 'gujik';
const LIST_CONTEXT = '구직';

export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(mhRows: Job[]): void {
  seedMhBase(mhRows, MENU_SCOPE);
}

export function snapshotGujikMatchHistoryPeekCache(): Record<string, unknown>[] | null {
  const snap = snapshotMhBase(MENU_SCOPE);
  return snap?.length ? [...snap] : null;
}

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
