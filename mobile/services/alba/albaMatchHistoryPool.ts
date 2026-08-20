/**
 * 아르바이트 목록 카드 상태 — 진행 중 MH 집계
 */
import { albaRepo } from './albaRepoAccess';
import { isRecruitJobMatchHistoryRow } from './albaMatchHelpers';
import { filterOutDeletedJobs } from './albaDeletedJobs';
import { filterOutCancelledAlbaMatchHistory } from './albaCancelledMatchHistory';

export async function fetchAlbaActiveMatchHistoryPool(): Promise<Record<string, unknown>[]> {
  const full = await albaRepo.getMatchHistories();
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((r) => isRecruitJobMatchHistoryRow(r)) as Record<string, unknown>[];
  return filterOutCancelledAlbaMatchHistory(
    filterOutDeletedJobs(mh) as Record<string, unknown>[],
  ) as Record<string, unknown>[];
}
