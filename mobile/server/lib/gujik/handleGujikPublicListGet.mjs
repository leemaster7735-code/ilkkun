/**
 * GET /api/gujik — 구직 전용 공개 목록. mobile_jobs_search 만.
 */
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin } from '../jobUtils.mjs';
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';
import { readGujikJobsList } from './gujikDbOps.mjs';
import { filterGujikPublicListRows } from './gujikPublicListFilter.mjs';

export function createHandleGujikPublicListGet(deps) {
  const { registrationApi } = deps;

  async function buildGujikPublicList() {
    let list = [];
    try {
      list = await readGujikJobsList();
    } catch (readErr) {
      console.error('[GET /api/gujik] readGujikJobsList failed', readErr);
      list = [];
    }
    let out = filterGujikPublicListRows(list);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/gujik] member join failed', enrichErr?.message || enrichErr);
    }
    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'gujik_match',
          logTag: 'GET /api/gujik',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/gujik] active MH enrich failed', mhErr?.message || mhErr);
    }
    return out;
  }

  return async function handleGujikPublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildGujikPublicList, {
        wantType: 'seeker',
        menuSegment: 'gujik',
      });
      if (cacheHandled) return;
      respondPublicJobsListWithEtag(req, res, await buildGujikPublicList());
    } catch (e) {
      console.error('[GET /api/gujik] fatal', e);
      return res.json([]);
    }
  };
}
