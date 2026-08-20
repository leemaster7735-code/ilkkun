/**
 * mobile_jobs_errand 정규화 컬럼 — body JSONB 와 이중 쓰기용 투영.
 * 마이그레이션: server/migrations/024_errand_jobs_geo_columns.sql
 */

import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';

let geoColumnsReadyCache = null;
let geoColumnsReadyAt = 0;
const GEO_READY_TTL_MS = 60_000;

function finiteCoord(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  if (n === 0) {
    /* 0,0 은 미설정으로 취급하지 않음 — 유효 좌표일 수 있음. 다만 lat=0&lng=0 동시만 제외는 호출측 */
  }
  return n;
}

/**
 * @param {Record<string, unknown>} job
 * @returns {{
 *   depLat: number|null,
 *   depLng: number|null,
 *   destLat: number|null,
 *   destLng: number|null,
 *   statusEnum: string|null,
 *   errandStatus: string|null,
 *   listingDeadlineAt: Date|null,
 * }}
 */
export function projectErrandJobGeoColumns(job) {
  const j = job && typeof job === 'object' ? job : {};
  let depLat = finiteCoord(j.errandDepartureLat, -90, 90);
  let depLng = finiteCoord(j.errandDepartureLng, -180, 180);
  if (depLat === 0 && depLng === 0) {
    depLat = null;
    depLng = null;
  }
  let destLat = finiteCoord(j.errandDestinationLat, -90, 90);
  let destLng = finiteCoord(j.errandDestinationLng, -180, 180);
  if (destLat === 0 && destLng === 0) {
    destLat = null;
    destLng = null;
  }
  const statusEnum = String(j.status || '').trim() || null;
  const errandStatus = String(j.errandStatus || '').trim() || null;
  let listingDeadlineAt = null;
  const rawDl = Number(j.errandListingDeadlineAt);
  if (Number.isFinite(rawDl) && rawDl > 0) {
    const ms = rawDl < 1_000_000_000_000 ? rawDl * 1000 : rawDl;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) listingDeadlineAt = d;
  }
  return {
    depLat,
    depLng,
    destLat,
    destLng,
    statusEnum,
    errandStatus,
    listingDeadlineAt,
  };
}

/**
 * 024 컬럼 존재 여부 (캐시). 미적용 환경에서는 body-only upsert 유지.
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandJobsGeoColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (geoColumnsReadyCache != null && now - geoColumnsReadyAt < GEO_READY_TTL_MS) {
    return geoColumnsReadyCache;
  }
  if (!pool) {
    geoColumnsReadyCache = false;
    geoColumnsReadyAt = now;
    return false;
  }
  try {
    if (!(await tableExists(pool, 'mobile_jobs_errand'))) {
      geoColumnsReadyCache = false;
      geoColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'mobile_jobs_errand'
         AND column_name = 'dep_geom'
       LIMIT 1`,
    );
    geoColumnsReadyCache = rows.length > 0;
  } catch {
    geoColumnsReadyCache = false;
  }
  geoColumnsReadyAt = now;
  return geoColumnsReadyCache;
}

export function clearErrandJobsGeoColumnsReadyCache() {
  geoColumnsReadyCache = null;
  geoColumnsReadyAt = 0;
}

/**
 * errand 격리 테이블 단건 — 024 geo 컬럼 포함(없으면 body-only 폴백).
 * @param {import('pg').Pool | import('pg').PoolClient} q
 * @param {string} table
 * @param {string} id
 * @param {{ forUpdate?: boolean }} [opts]
 */
export async function queryErrandJobRowWithGeo(q, table, id, opts = {}) {
  const tn = String(table || '').trim();
  const jobId = String(id || '').trim();
  if (!tn || !jobId) return null;
  const lock = opts.forUpdate ? ' FOR UPDATE' : '';
  try {
    const { rows } = await q.query(
      `SELECT id, body, updated_at, dep_lat, dep_lng, dest_lat, dest_lng
       FROM ${tn}
       WHERE id = $1
       LIMIT 1${lock}`,
      [jobId],
    );
    return rows[0] || null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e || '');
    if (!/dep_lat|column .* does not exist/i.test(msg)) throw e;
    const { rows } = await q.query(
      `SELECT id, body, updated_at FROM ${tn} WHERE id = $1 LIMIT 1${lock}`,
      [jobId],
    );
    return rows[0] || null;
  }
}
