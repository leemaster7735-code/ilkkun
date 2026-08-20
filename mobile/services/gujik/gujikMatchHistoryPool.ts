/**
 * 구직 목록 카드 상태 — 진행 중 MH 집계
 */
import { gujikRepo } from './gujikRepoAccess';
import { isRecruitJobMatchHistoryRow } from './gujikMatchHelpers';
import { filterOutDeletedJobs } from './gujikDeletedJobs';
import { filterOutCancelledGujikMatchHistory } from './gujikCancelledMatchHistory';

export async function fetchGujikActiveMatchHistoryPool(): Promise<Record<string, unknown>[]> {
  const full = await gujikRepo.getMatchHistories();
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((r) => isRecruitJobMatchHistoryRow(r)) as Record<string, unknown>[];
  return filterOutCancelledGujikMatchHistory(
    filterOutDeletedJobs(mh) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}
