/**
 * 상품경매 진행(매칭) 탭 — MH 조회·필터.
 */
import {
  peekAuctionMatchHistoriesForInstantUI,
  auctionMatchHistoryRepo,
} from './auctionRepoAccess';
import { filterOutDeletedJobs } from './auctionDeletedJobs';
import { isAuctionMatchHistoryRow } from './auctionMatchHelpers';

export async function fetchAuctionMatchHistories(opts?: {
  bustLiveCache?: boolean;
}): Promise<Record<string, unknown>[]> {
  const full = await auctionMatchHistoryRepo.getJobsFullListForMatchHistory(undefined, {
    bustLiveCache: opts?.bustLiveCache === true,
  });
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((row) => isAuctionMatchHistoryRow(row)) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}

export function peekAuctionMatchHistoriesForMatchTab(): Record<string, unknown>[] | null {
  const cached = peekAuctionMatchHistoriesForInstantUI();
  if (!cached?.length) return null;
  const mh = cached.filter((row) => isAuctionMatchHistoryRow(row)) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}
