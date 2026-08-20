/**
 * 부동산 전용 repo 진입점 — 다른 메뉴 repo·jobsRepo 직접 사용 금지.
 */
export {
  storeTransferRealRepo as storeTransferRepo,
} from '../repositories/storeTransferRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { storeTransferRealRepo } from '../repositories/storeTransferRepo';
import { peekMenuSegmentListForInstantUI } from '../repositories/menuSegmentRepo';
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
import { mapBackendToFrontend } from './storeTransferJobMapper';

const MENU_SCOPE = 'storeTransfer';
const LIST_CONTEXT = '부동산';

export function peekStoreTransferListForInstantUI(): Job[] | null {
  return peekMenuSegmentListForInstantUI('storeTransfer') as Job[] | null;
}

export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(mhRows: Job[]): void {
  seedMhBase(mhRows, MENU_SCOPE);
}

export const getStoreTransferList = (
  ...args: Parameters<typeof storeTransferRealRepo.getStoreTransferList>
) => storeTransferRealRepo.getStoreTransferList(...args);

export async function getJobDetail(id: string): Promise<Job> {
  return storeTransferRealRepo.getStoreTransferDetail(id);
}

export function peekStoreTransferMatchHistoriesForInstantUI(): Job[] | null {
  const mem = mhMemKey(MENU_SCOPE);
  const offline = mhOfflineKey(MENU_SCOPE);
  const live = jobsLiveListByContext.get(mem);
  if (live?.rows?.length) return live.rows;
  return readJobsCacheFallback(offline);
}

export const storeTransferMatchHistoryRepo = createMenuMatchListHttp({
  listPath: ENDPOINTS.STORE_TRANSFER.MATCH_LIST,
  menuScope: MENU_SCOPE,
  mapRow: mapBackendToFrontend,
});

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
