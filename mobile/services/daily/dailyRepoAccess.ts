/** 일당 전용 repo 진입점 */
export {
  dailyWageRealRepo as dailyWageRepo,
  invalidateDailyJobsListLiveCache,
  peekDailyPostingsForInstantUI,
} from '../repositories/dailyWageRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { invalidateJobsListLiveCache as invListBase } from '../repositories/jobsListCache';
import {
  invalidateJobsMatchHistoryLiveCache as invMhBase,
  seedJobsMatchHistoryPeekCache as seedMhBase,
  snapshotJobsMatchHistoryPeekCache as snapshotMhBase,
  type Job,
} from '../repositories/jobsRepo';

const MENU_SCOPE = 'daily';
const LIST_CONTEXT = '일당';

export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(mhRows: Job[]): void {
  seedMhBase(mhRows, MENU_SCOPE);
}

export function snapshotDailyMatchHistoryPeekCache(): Record<string, unknown>[] | null {
  const snap = snapshotMhBase(MENU_SCOPE);
  return snap?.length ? [...snap] : null;
}

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
