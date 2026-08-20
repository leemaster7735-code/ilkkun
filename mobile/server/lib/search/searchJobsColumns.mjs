/**
 * mobile_jobs_search / mobile_jobs_search_match 정규화 컬럼.
 * body 핫필드 매핑은 구인(027)과 동일 → project 함수 재사용.
 * 마이그레이션: server/migrations/028_search_jobs_columns.sql
 */

import { getRemoteConfigPool } from '../dbUtils.mjs';
import { firstExistingListingTable } from '../listingTableResolve.mjs';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
} from '../recruit/recruitJobsColumns.mjs';

export const projectSearchJobColumns = projectRecruitJobColumns;
export const projectSearchMatchColumns = projectRecruitMatchColumns;

let searchColumnsReadyCache = null;
let searchColumnsReadyAt = 0;
let searchMatchColumnsReadyCache = null;
let searchMatchColumnsReadyAt = 0;
const READY_TTL_MS = 60_000;

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function searchJobsColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (searchColumnsReadyCache != null && now - searchColumnsReadyAt < READY_TTL_MS) {
    return searchColumnsReadyCache;
  }
  if (!pool) {
    searchColumnsReadyCache = false;
    searchColumnsReadyAt = now;
    return false;
  }
  try {
    const tn = await firstExistingListingTable(pool, 'mobile_jobs_gujik', 'mobile_jobs_search');
    if (!tn) {
      searchColumnsReadyCache = false;
      searchColumnsReadyAt = now;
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
    searchColumnsReadyCache = rows.length > 0;
  } catch {
    searchColumnsReadyCache = false;
  }
  searchColumnsReadyAt = now;
  return searchColumnsReadyCache;
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function searchMatchColumnsReady(pool = getRemoteConfigPool()) {
  const now = Date.now();
  if (
    searchMatchColumnsReadyCache != null &&
    now - searchMatchColumnsReadyAt < READY_TTL_MS
  ) {
    return searchMatchColumnsReadyCache;
  }
  if (!pool) {
    searchMatchColumnsReadyCache = false;
    searchMatchColumnsReadyAt = now;
    return false;
  }
  try {
    const tn = await firstExistingListingTable(
      pool,
      'mobile_jobs_gujik_match',
      'mobile_jobs_search_match',
    );
    if (!tn) {
      searchMatchColumnsReadyCache = false;
      searchMatchColumnsReadyAt = now;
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
    searchMatchColumnsReadyCache = rows.length > 0;
  } catch {
    searchMatchColumnsReadyCache = false;
  }
  searchMatchColumnsReadyAt = now;
  return searchMatchColumnsReadyCache;
}

export function clearSearchJobsColumnsReadyCache() {
  searchColumnsReadyCache = null;
  searchColumnsReadyAt = 0;
  searchMatchColumnsReadyCache = null;
  searchMatchColumnsReadyAt = 0;
}
