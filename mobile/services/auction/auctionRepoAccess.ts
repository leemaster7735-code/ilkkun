/**
 * 상품판매 전용 repo 진입점 — 다른 메뉴 repo·jobsRepo 직접 사용 금지.
 */
export {
  auctionRealRepo as auctionRepo,
  peekAuctionListForInstantUI,
} from '../repositories/auctionRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { auctionRealRepo } from '../repositories/auctionRepo';
import { invalidateJobsListLiveCache as invListBase } from '../repositories/jobsListCache';
import {
  invalidateJobsMatchHistoryLiveCache as invMhBase,
  seedJobsMatchHistoryPeekCache as seedMhBase,
  type Job,
} from '../repositories/jobsRepo';
import {
  jobsLiveListByContext,
  mhMemKey,
  mhOfflineKey,
  readJobsCacheFallback,
} from '../repositories/jobsListCache';
import { ENDPOINTS } from '../api/endpoints';
import { createMenuMatchListHttp } from '../menuIsolation/createMenuMatchListHttp';
import { mapBackendToFrontend } from './auctionJobMapper';

const MENU_SCOPE = 'auction';
const LIST_CONTEXT = '상품판매';

export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(mhRows: Job[]): void {
  seedMhBase(mhRows, MENU_SCOPE);
}

export const getAuctionList = (...args: Parameters<typeof auctionRealRepo.getAuctionList>) =>
  auctionRealRepo.getAuctionList(...args);

/** 등록 모달 수정·상세 — 메뉴 전용 */
export async function getJobDetail(id: string): Promise<Job> {
  return auctionRealRepo.getAuctionDetail(id);
}

export function peekAuctionMatchHistoriesForInstantUI(): Job[] | null {
  const mem = mhMemKey(MENU_SCOPE);
  const offline = mhOfflineKey(MENU_SCOPE);
  const live = jobsLiveListByContext.get(mem);
  if (live?.rows?.length) return live.rows;
  return readJobsCacheFallback(offline);
}

export const auctionMatchHistoryRepo = createMenuMatchListHttp({
  listPath: ENDPOINTS.AUCTION.MATCH_LIST,
  menuScope: MENU_SCOPE,
  mapRow: mapBackendToFrontend,
});

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
