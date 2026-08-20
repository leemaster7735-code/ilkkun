/**
 * mobile_jobs_store_transfer / _match — 부동산 (027~030 동일 핫필드).
 * 마이그레이션: server/migrations/031_store_transfer_jobs_columns.sql
 */
import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';
import { firstExistingListingTable } from '../listingTableResolve.mjs';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
} from '../recruit/recruitJobsColumns.mjs';

export const projectStoreTransferJobColumns = projectRecruitJobColumns;
export const projectStoreTransferMatchColumns = projectRecruitMatchColumns;

let jobsReadyCache = null;
let jobsReadyAt = 0;
let matchReadyCache = null;
let matchReadyAt = 0;
const TTL = 60_000;

async function colReady(pool, table, column, cache) {
  const now = Date.now();
  if (cache.v != null && now - cache.at < TTL) return cache.v;
  if (!pool) {
    cache.v = false;
    cache.at = now;
    return false;
  }
  try {
    if (!(await tableExists(pool, table))) {
      cache.v = false;
      cache.at = now;
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1 AND column_name=$2 LIMIT 1`,
      [table, column],
    );
    cache.v = rows.length > 0;
  } catch {
    cache.v = false;
  }
  cache.at = now;
  return cache.v;
}

const jobsCache = {
  get v() {
    return jobsReadyCache;
  },
  set v(x) {
    jobsReadyCache = x;
  },
  get at() {
    return jobsReadyAt;
  },
  set at(x) {
    jobsReadyAt = x;
  },
};
const matchCache = {
  get v() {
    return matchReadyCache;
  },
  set v(x) {
    matchReadyCache = x;
  },
  get at() {
    return matchReadyAt;
  },
  set at(x) {
    matchReadyAt = x;
  },
};

export async function storeTransferJobsColumnsReady(pool = getRemoteConfigPool()) {
  const tn = await firstExistingListingTable(pool, 'mobile_jobs_store', 'mobile_jobs_store_transfer');
  if (!tn) {
    jobsReadyCache = false;
    jobsReadyAt = Date.now();
    return false;
  }
  return colReady(pool, tn, 'status_enum', jobsCache);
}

export async function storeTransferMatchColumnsReady(pool = getRemoteConfigPool()) {
  const tn = await firstExistingListingTable(
    pool,
    'mobile_jobs_store_match',
    'mobile_jobs_store_transfer_match',
  );
  if (!tn) {
    matchReadyCache = false;
    matchReadyAt = Date.now();
    return false;
  }
  return colReady(pool, tn, 'origin_id', matchCache);
}
