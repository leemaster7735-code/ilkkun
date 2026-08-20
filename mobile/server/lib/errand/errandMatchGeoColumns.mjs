/**
 * mobile_jobs_errand_match 정규화 컬럼 — body JSONB 이중 쓰기용 투영.
 * 마이그레이션: server/migrations/025_errand_match_geo_columns.sql
 */

import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';
import { projectErrandJobGeoColumns } from './errandJobsGeoColumns.mjs';

let matchColumnsReadyCache = null;
let matchColumnsReadyAt = 0;
const READY_TTL_MS = 60_000;

/**
 * @param {Record<string, unknown>} job
 */
export function projectErrandMatchColumns(job) {
  const j = job && typeof job === 'object' ? job : {};
  const geo = projectErrandJobGeoColumns(j);
  const originId = String(j.matchOriginId || '').trim() || null;
  const requester =
    String(j.matchRequesterLoginId || j.matchRequesterUserId || '')
      .trim()
      .toLowerCase() || null;
  const poster = String(j.authorLoginId || '').trim().toLowerCase() || null;
  let hideFromMatchList = null;
  if (j.hideFromMatchList === true) hideFromMatchList = true;
  else if (j.hideFromMatchList === false) hideFromMatchList = false;
  else {
    const raw = String(j.hideFromMatchList || '')
      .trim()
      .toLowerCase();
    if (raw === 'true' || raw === '1') hideFromMatchList = true;
    else if (raw === 'false' || raw === '0') hideFromMatchList = false;
  }
  return {
    originId,
    requesterLoginId: requester,
    posterLoginId: poster,
    hideFromMatchList,
    ...geo,
  };
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandMatchGeoColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (matchColumnsReadyCache != null && now - matchColumnsReadyAt < READY_TTL_MS) {
    return matchColumnsReadyCache;
  }
  if (!pool) {
    matchColumnsReadyCache = false;
    matchColumnsReadyAt = now;
    return false;
  }
  try {
    if (!(await tableExists(pool, 'mobile_jobs_errand_match'))) {
      matchColumnsReadyCache = false;
      matchColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'mobile_jobs_errand_match'
         AND column_name = 'origin_id'
       LIMIT 1`,
    );
    matchColumnsReadyCache = rows.length > 0;
  } catch {
    matchColumnsReadyCache = false;
  }
  matchColumnsReadyAt = now;
  return matchColumnsReadyCache;
}

export function clearErrandMatchGeoColumnsReadyCache() {
  matchColumnsReadyCache = null;
  matchColumnsReadyAt = 0;
}

/** SQL fragment: origin 매칭 — 025 컬럼 우선, body 폴백 */
export function errandMatchOriginIdSql(alias = 'e') {
  const a = String(alias || 'e').trim() || 'e';
  return `COALESCE(${a}.origin_id, ${a}.body->>'matchOriginId')`;
}
