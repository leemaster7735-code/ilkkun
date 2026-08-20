/**
 * GET /api/alba — 아르바이트 전용 공개 목록. mobile_jobs_alba 만.
 */
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin } from '../jobUtils.mjs';
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';
import { readAlbaJobsList } from './albaDbOps.mjs';
import { filterAlbaPublicListRows } from './albaPublicListFilter.mjs';

export function createHandleAlbaPublicListGet(deps) {
  const { registrationApi } = deps;

  async function buildAlbaPublicList() {
    let list = [];
    try {
      list = await readAlbaJobsList();
    } catch (readErr) {
      console.error('[GET /api/alba] readAlbaJobsList failed', readErr);
      list = [];
    }
    let out = filterAlbaPublicListRows(list);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/alba] member join failed', enrichErr?.message || enrichErr);
    }
    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'alba_match',
          logTag: 'GET /api/alba',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/alba] active MH enrich failed', mhErr?.message || mhErr);
    }
    return out;
  }

  return async function handleAlbaPublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildAlbaPublicList, {
        wantType: '_full',
        menuSegment: 'alba',
      });
      if (cacheHandled) return;
      respondPublicJobsListWithEtag(req, res, await buildAlbaPublicList());
    } catch (e) {
      console.error('[GET /api/alba] fatal', e);
      return res.json([]);
    }
  };
}
