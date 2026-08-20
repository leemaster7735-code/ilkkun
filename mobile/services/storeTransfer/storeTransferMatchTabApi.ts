/**
 * 부동산 진행(매칭) 탭 — MH 조회·필터.
 */
import {
  peekStoreTransferMatchHistoriesForInstantUI,
  storeTransferMatchHistoryRepo,
} from './storeTransferRepoAccess';
import { filterOutDeletedJobs } from './storeTransferDeletedJobs';
import { isStoreTransferMatchHistoryRow } from './storeTransferMatchHelpers';

export async function fetchStoreTransferMatchHistories(opts?: {
  bustLiveCache?: boolean;
}): Promise<Record<string, unknown>[]> {
  const full = await storeTransferMatchHistoryRepo.getJobsFullListForMatchHistory(undefined, {
    bustLiveCache: opts?.bustLiveCache === true,
  });
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((row) =>
    isStoreTransferMatchHistoryRow(row as Record<string, unknown>),
  ) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}

export function peekStoreTransferMatchHistoriesForMatchTab(): Record<string, unknown>[] | null {
  const cached = peekStoreTransferMatchHistoriesForInstantUI();
  if (!cached?.length) return null;
  const mh = cached.filter((row) =>
    isStoreTransferMatchHistoryRow(row as Record<string, unknown>),
  ) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}
