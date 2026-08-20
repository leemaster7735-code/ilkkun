/**
 * GET /api/errand — 심부름 메뉴 전용 공개 목록 (구인 handlePublicJobsListRoute 와 분리).
 * PG: mobile_jobs_errand · readJobsListNarrow('errand') SSOT.
 */
import { isJobsListNarrowReadEnabled, readJobsListNarrow } from '../readJobsListNarrow.mjs';
import { applyPublicJobsOutputPipeline } from '../../../services/errand/errandMatchHistoryRules.mjs';
import {
  handleJobsListGetWithCache,
  respondPublicJobsListWithEtag,
} from '../jobsListCacheGate.mjs';
import { filterErrandPublicListRows } from './errandPublicListFilter.mjs';
import { expireErrandListingsPastDeadline } from './expireErrandListingsPastDeadline.mjs';
import { enrichOriginsWithActiveMatchCounts } from '../createOriginListMatchEnrich.mjs';

/**
 * @param {{
 *   getRemoteConfigPool: () => import('pg').Pool | null;
 *   jobFromPgRow: (row: unknown) => Record<string, unknown> | null;
 *   useMobileJobsIsolationStorage: (deps: object) => Promise<boolean>;
 *   jobsStorageDeps: object;
 *   useMobileJobsByMenuStorage: (deps: object) => Promise<boolean>;
 *   readJobsFile: () => Promise<unknown[]>;
 *   registrationApi: { getMemberJoinInfoMap: () => Promise<Map<string, unknown>> };
 *   enrichJobsWithMemberJoin: (rows: unknown[], map: Map<string, unknown>) => unknown[];
 *   upsertJobToPostgres?: (job: Record<string, unknown>, opts?: object) => Promise<unknown>;
 * }} deps
 */
export function createHandleErrandPublicListGet(deps) {
  const {
    getRemoteConfigPool,
    jobFromPgRow,
    useMobileJobsIsolationStorage,
    jobsStorageDeps,
    useMobileJobsByMenuStorage,
    readJobsFile,
    registrationApi,
    enrichJobsWithMemberJoin,
    upsertJobToPostgres,
  } = deps;

  function buildNarrowReadDeps() {
    const pool = getRemoteConfigPool();
    if (!pool) return null;
    return {
      pool,
      jobFromPgRow,
      useIsolation: () => useMobileJobsIsolationStorage(jobsStorageDeps),
      useByMenu: () => useMobileJobsByMenuStorage(jobsStorageDeps),
    };
  }

  async function buildErrandPublicList() {
    let list = [];
    const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);

    if (isolation || isJobsListNarrowReadEnabled()) {
      const narrowDeps = buildNarrowReadDeps();
      if (narrowDeps) {
        list = await readJobsListNarrow(narrowDeps, 'errand', 'posting');
      }
    }

    if (!list.length && !isolation) {
      try {
        list = await readJobsFile();
      } catch (readErr) {
        console.error('[GET /api/errand] readJobsFile failed', readErr);
        list = [];
      }
    }

    let out = applyPublicJobsOutputPipeline(list);
    /** 마감 경과 → 미체결 DB 반영(응답 지연 최소 — 실패해도 필터로 숨김) */
    if (typeof upsertJobToPostgres === 'function') {
      try {
        await expireErrandListingsPastDeadline(out, { upsertJobToPostgres });
      } catch (expireErr) {
        console.warn('[GET /api/errand] expire sweep failed', expireErr?.message || expireErr);
      }
    }
    out = filterErrandPublicListRows(out);

    try {
      const joinMap = await registrationApi.getMemberJoinInfoMap();
      out = enrichJobsWithMemberJoin(out, joinMap);
    } catch (enrichErr) {
      console.warn('[GET /api/errand] member join failed', enrichErr?.message || enrichErr);
    }

    try {
      const pool = getRemoteConfigPool();
      if (pool) {
        out = await enrichOriginsWithActiveMatchCounts(out, pool, {
          matchMenuKey: 'errand_match',
          logTag: 'GET /api/errand',
          applyCountField: 'errandApplyCount',
          jobFromPgRow,
        });
      }
    } catch (mhErr) {
      console.warn('[GET /api/errand] active MH enrich failed', mhErr?.message || mhErr);
    }

    return out;
  }

  return async function handleErrandPublicListGet(req, res) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const cacheHandled = await handleJobsListGetWithCache(req, res, buildErrandPublicList, {
        wantType: 'posting',
        menuSegment: 'errand',
      });
      if (cacheHandled) return;

      const payload = await buildErrandPublicList();
      respondPublicJobsListWithEtag(req, res, payload);
    } catch (e) {
      console.error('[GET /api/errand] fatal', e);
      return res.json([]);
    }
  };
}
