import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 부동산 원글 — mobile_jobs_store (레거시 mobile_jobs_store_transfer) */
const api = createMenuOriginDbOps({
  label: 'storeDbOps',
  preferredTable: 'mobile_jobs_store',
  legacyTable: 'mobile_jobs_store_transfer',
  matchPreferredTable: 'mobile_jobs_store_match',
  matchLegacyTable: 'mobile_jobs_store_transfer_match',
});

export const readStoreJobsList = api.readList;
export const getStoreJobById = api.getById;
export const insertStoreJob = api.insert;
export const updateStoreJob = api.update;
export const deleteStoreJob = api.remove;
export const getStoreMatchById = api.getMatchById;
export const deleteStoreMatch = api.removeMatch;
export const deleteStoreMatchesForOrigin = api.removeMatchesForOrigin;

/** 레거시 이름 */
export const readStoreTransferJobsList = readStoreJobsList;
