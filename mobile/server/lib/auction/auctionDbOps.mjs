import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 상품판매 원글 — mobile_jobs_auction (레거시 mobile_jobs_closeout) */
const api = createMenuOriginDbOps({
  label: 'auctionDbOps',
  preferredTable: 'mobile_jobs_auction',
  legacyTable: 'mobile_jobs_closeout',
  matchPreferredTable: 'mobile_jobs_auction_match',
  matchLegacyTable: 'mobile_jobs_closeout_match',
});

export const readAuctionJobsList = api.readList;
export const getAuctionJobById = api.getById;
export const insertAuctionJob = api.insert;
export const updateAuctionJob = api.update;
export const deleteAuctionJob = api.remove;
export const getAuctionMatchById = api.getMatchById;
export const deleteAuctionMatch = api.removeMatch;
export const deleteAuctionMatchesForOrigin = api.removeMatchesForOrigin;

/** 레거시 이름 */
export const readCloseoutJobsList = readAuctionJobsList;
