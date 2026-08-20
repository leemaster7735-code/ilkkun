/**
 * GET /api/errand — mobile_jobs_errand 목록 (readJobsListNarrow SSOT 위임).
 * 예전 JSONB projection·jobMatchesListWantType 전용 경로는 운영 [] 회귀 원인이 되어 제거.
 */

import { readJobsListNarrow } from '../readJobsListNarrow.mjs';
import { ERRAND_LIST_DEFAULT_LIMIT, ERRAND_LIST_MAX_LIMIT } from './errandListProjection.mjs';

/**
 * @param {{
 *   pool: import('pg').Pool;
 *   jobFromPgRow: (row: unknown) => Record<string, unknown> | null;
 *   useIsolation?: () => Promise<boolean>;
 *   useByMenu?: () => Promise<boolean>;
 * }} deps
 * @param {{ page?: number; limit?: number }} opts
 */
export async function readErrandListPaginated(deps, opts = {}) {
  const page = Math.max(1, Number(opts.page) || 1);
  const limit = Math.min(
    ERRAND_LIST_MAX_LIMIT,
    Math.max(1, Number(opts.limit) || ERRAND_LIST_DEFAULT_LIMIT),
  );

  const narrowDeps = {
    pool: deps.pool,
    jobFromPgRow: deps.jobFromPgRow,
    useIsolation: deps.useIsolation || (async () => true),
    useByMenu: deps.useByMenu || (async () => false),
  };

  if (!narrowDeps.pool) {
    return { items: [], page, limit, hasMore: false };
  }

  let all = [];
  try {
    all = await readJobsListNarrow(narrowDeps, 'errand', 'posting');
  } catch (e) {
    console.warn('[readErrandListPaginated] readJobsListNarrow failed', e?.message || e);
    return { items: [], page, limit, hasMore: false };
  }

  const offset = (page - 1) * limit;
  const slice = all.slice(offset, offset + limit + 1);
  const hasMore = slice.length > limit;
  const items = hasMore ? slice.slice(0, limit) : slice;

  return { items, page, limit, hasMore };
}
