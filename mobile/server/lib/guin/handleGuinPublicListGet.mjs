/**
 * GET /api/guin — 구인 전용 공개 목록.
 * mobile_jobs_guin 만 조회. jobsRoutes.handlePublicJobsListRoute · 4메뉴 SSOT 스캔 금지.
 */
import { jobFromPgRow, getRemoteConfigPool } from '../dbUtils.mjs';
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { enrichJobsWithMemberJoin } from '../jobUtils.mjs';
import { enrichGuinOriginsWithActiveMatchState } from './guinLiveListMatchEnrich.mjs';
import { readGuinJobsList } from './guinDbOps.mjs';
import { filterGuinPublicListRows } from './guinPublicListFilter.mjs';

/**
 * @param {{
 *   registrationApi: { getMemberJoinInfoMap: () => Promise<Map<string, unknown>> };
 * }} deps
 */
export function createHandleGuinPublicListGet(deps) {
  const { registrationApi } = deps;

  /**
   * @param {'posting'|'seeker'} wantType
   */
  async function buildGuinPublicList(wantType) {
    let list = [];
    try {
      list = await readGuinJobsList();
    } catch (readErr) {
      console.error('[GET /api/guin] readGuinJobsList failed', readErr);
      list = [];
    }

    let out = filterGuinPublicListRows(list, wantType);

    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/guin] member join failed', enrichErr?.message || enrichErr);
    }

    const pool = getRemoteConfigPool();
    if (pool && wantType !== 'seeker') {
      try {
        out = await enrichGuinOriginsWithActiveMatchState(out, pool, jobFromPgRow);
      } catch (guinEnrichErr) {
        console.warn('[GET /api/guin] active MH enrich failed', guinEnrichErr?.message || guinEnrichErr);
      }
    }

    return out;
  }

  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {'posting'|'seeker'} [wantType]
   */
  return async function handleGuinPublicListGet(req, res, wantType = 'posting') {
    const wt = wantType === 'seeker' ? 'seeker' : 'posting';
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(
        req,
        res,
        () => buildGuinPublicList(wt),
        { wantType: wt, menuSegment: 'guin' },
      );
      if (cacheHandled) return;

      const payload = await buildGuinPublicList(wt);
      respondPublicJobsListWithEtag(req, res, payload);
    } catch (e) {
      console.error('[GET /api/guin] fatal', e);
      return res.json([]);
    }
  };
}
