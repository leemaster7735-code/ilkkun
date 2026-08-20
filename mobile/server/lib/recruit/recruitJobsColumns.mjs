/**
 * mobile_jobs_recruit / mobile_jobs_recruit_match 정규화 컬럼 투영.
 * 마이그레이션: server/migrations/027_recruit_jobs_columns.sql
 */

import { firstExistingListingTable } from '../listingTableResolve.mjs';
import { getRemoteConfigPool } from '../dbUtils.mjs';

let recruitColumnsReadyCache = null;
let recruitColumnsReadyAt = 0;
let recruitMatchColumnsReadyCache = null;
let recruitMatchColumnsReadyAt = 0;
const READY_TTL_MS = 60_000;

function finiteCoord(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function parseAdEndDateToDate(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const day = s.slice(0, 10);
  /** 서울 일자 끝 ≈ UTC 14:59:59 — SQL 백필과 동일 의도 */
  const d = new Date(`${day}T14:59:59.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * @param {Record<string, unknown>} job
 */
export function projectRecruitJobColumns(job) {
  const j = job && typeof job === 'object' ? job : {};
  let lat = finiteCoord(j.latitude ?? j.lat, -90, 90);
  let lng = finiteCoord(j.longitude ?? j.lng, -180, 180);
  if (lat === 0 && lng === 0) {
    lat = null;
    lng = null;
  }
  const statusEnum = String(j.status || '').trim() || null;
  const authorLoginId =
    String(j.authorLoginId || j.loginId || '')
      .trim()
      .toLowerCase() || null;
  let isDeleted = false;
  if (j.isDeleted === true) isDeleted = true;
  else if (j.isDeleted === false) isDeleted = false;
  else {
    const raw = String(j.isDeleted || '')
      .trim()
      .toLowerCase();
    isDeleted = raw === 'true' || raw === '1' || raw === 't';
  }
  const regionCode =
    String(j.recruitWorkZonecode || j.regionCode || '').trim() ||
    (String(j.address || '').match(/\[(\d{5})\]/) || [])[1] ||
    null;
  const jobType = String(j.category || j.jobType || '').trim() || null;
  let listingDeadlineAt = parseAdEndDateToDate(j.adEndDate);
  if (!listingDeadlineAt) {
    const rawDl = Number(j.listingDeadlineAt);
    if (Number.isFinite(rawDl) && rawDl > 0) {
      const ms = rawDl < 1_000_000_000_000 ? rawDl * 1000 : rawDl;
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) listingDeadlineAt = d;
    }
  }
  return {
    statusEnum,
    authorLoginId,
    isDeleted,
    regionCode,
    jobType,
    lat,
    lng,
    listingDeadlineAt,
  };
}

/**
 * @param {Record<string, unknown>} job
 */
export function projectRecruitMatchColumns(job) {
  const j = job && typeof job === 'object' ? job : {};
  const originId = String(j.matchOriginId || '').trim() || null;
  const requesterLoginId =
    String(j.matchRequesterLoginId || j.matchRequesterUserId || j.loginId || '')
      .trim()
      .toLowerCase() || null;
  const posterLoginId = String(j.authorLoginId || '').trim().toLowerCase() || null;
  const statusEnum = String(j.status || '').trim() || null;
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
    requesterLoginId,
    posterLoginId,
    statusEnum,
    hideFromMatchList,
  };
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function recruitJobsColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (recruitColumnsReadyCache != null && now - recruitColumnsReadyAt < READY_TTL_MS) {
    return recruitColumnsReadyCache;
  }
  if (!pool) {
    recruitColumnsReadyCache = false;
    recruitColumnsReadyAt = now;
    return false;
  }
  try {
    const tn = await firstExistingListingTable(pool, 'mobile_jobs_guin', 'mobile_jobs_recruit');
    if (!tn) {
      recruitColumnsReadyCache = false;
      recruitColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = $1
         AND column_name = 'status_enum'
       LIMIT 1`,
      [tn],
    );
    recruitColumnsReadyCache = rows.length > 0;
  } catch {
    recruitColumnsReadyCache = false;
  }
  recruitColumnsReadyAt = now;
  return recruitColumnsReadyCache;
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function recruitMatchColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (
    recruitMatchColumnsReadyCache != null &&
    now - recruitMatchColumnsReadyAt < READY_TTL_MS
  ) {
    return recruitMatchColumnsReadyCache;
  }
  if (!pool) {
    recruitMatchColumnsReadyCache = false;
    recruitMatchColumnsReadyAt = now;
    return false;
  }
  try {
    const tn = await firstExistingListingTable(
      pool,
      'mobile_jobs_guin_match',
      'mobile_jobs_recruit_match',
    );
    if (!tn) {
      recruitMatchColumnsReadyCache = false;
      recruitMatchColumnsReadyAt = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = $1
         AND column_name = 'origin_id'
       LIMIT 1`,
      [tn],
    );
    recruitMatchColumnsReadyCache = rows.length > 0;
  } catch {
    recruitMatchColumnsReadyCache = false;
  }
  recruitMatchColumnsReadyAt = now;
  return recruitMatchColumnsReadyCache;
}

export function clearRecruitJobsColumnsReadyCache() {
  recruitColumnsReadyCache = null;
  recruitColumnsReadyAt = 0;
  recruitMatchColumnsReadyCache = null;
  recruitMatchColumnsReadyAt = 0;
}
