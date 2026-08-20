/**
 * 일당 목록 카드 상태 — 진행 중 MH 집계
 */
import { dailyWageRepo } from './dailyRepoAccess';
import { isRecruitJobMatchHistoryRow } from './dailyMatchHelpers';
import { filterOutDeletedJobs } from './dailyDeletedJobs';
import { filterOutCancelledDailyMatchHistory } from './dailyCancelledMatchHistory';

export async function fetchDailyActiveMatchHistoryPool(): Promise<Record<string, unknown>[]> {
  const full = await dailyWageRepo.getMatchHistories();
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((r) => isRecruitJobMatchHistoryRow(r)) as Record<string, unknown>[];
  return filterOutCancelledDailyMatchHistory(
    filterOutDeletedJobs(mh) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}
