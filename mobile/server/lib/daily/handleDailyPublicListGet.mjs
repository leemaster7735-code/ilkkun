/**
 * GET /api/daily — 일당 전용 공개 목록. mobile_jobs_daily 만.
 */
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin } from '../jobUtils.mjs';
import { getRemoteConfigPool, jobFromPgRow } from '../dbUtils.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';
import { readDailyJobsList } from './dailyDbOps.mjs';
import { filterDailyPublicListRows } from './dailyPublicListFilter.mjs';

export function createHandleDailyPublicListGet(deps) {
  const { registrationApi } = deps;

  async function buildDailyPublicList() {
    let list = [];
    try {
      list = await readDailyJobsList();
    } catch (readErr) {
      console.error('[GET /api/daily] readDailyJobsList failed', readErr);
      list = [];
    }
    let out = filterDailyPublicListRows(list);
    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/daily] member join failed', enrichErr?.message || enrichErr);
    }
    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'daily_match',
          logTag: 'GET /api/daily',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/daily] active MH enrich failed', mhErr?.message || mhErr);
    }
    return out;
  }

  return async function handleDailyPublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildDailyPublicList, {
        wantType: '_full',
        menuSegment: 'daily',
      });
      if (cacheHandled) return;
      respondPublicJobsListWithEtag(req, res, await buildDailyPublicList());
    } catch (e) {
      console.error('[GET /api/daily] fatal', e);
      return res.json([]);
    }
  };
}
