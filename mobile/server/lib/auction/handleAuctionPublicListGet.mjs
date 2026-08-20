/**
 * GET /api/auction — 상품판매 전용 공개 목록. mobile_jobs_auction (레거시 closeout).
 */
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin } from '../jobUtils.mjs';
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';
import { readAuctionJobsList } from './auctionDbOps.mjs';
import { filterAuctionPublicListRows } from './auctionPublicListFilter.mjs';

export function createHandleAuctionPublicListGet(deps) {
  const { registrationApi } = deps;

  async function buildAuctionPublicList() {
    let list = [];
    try {
      list = await readAuctionJobsList();
    } catch (readErr) {
      console.error('[GET /api/auction] readAuctionJobsList failed', readErr);
      list = [];
    }
    let out = filterAuctionPublicListRows(list);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/auction] member join failed', enrichErr?.message || enrichErr);
    }
    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'auction_match',
          logTag: 'GET /api/auction',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/auction] active MH enrich failed', mhErr?.message || mhErr);
    }
    return out;
  }

  return async function handleAuctionPublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildAuctionPublicList, {
        wantType: 'posting',
        menuSegment: 'auction',
      });
      if (cacheHandled) return;
      respondPublicJobsListWithEtag(req, res, await buildAuctionPublicList());
    } catch (e) {
      console.error('[GET /api/auction] fatal', e);
      return res.json([]);
    }
  };
}

export const createHandleCloseoutPublicListGet = createHandleAuctionPublicListGet;
