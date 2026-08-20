/**
 * mobile_jobs_closeout / _match — 상품판매 (027~030 동일 핫필드).
 * 마이그레이션: server/migrations/032_closeout_jobs_columns.sql
 */
import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';
import { firstExistingListingTable } from '../listingTableResolve.mjs';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
} from '../recruit/recruitJobsColumns.mjs';

export const projectCloseoutJobColumns = projectRecruitJobColumns;
export const projectCloseoutMatchColumns = projectRecruitMatchColumns;

let jobsReadyCache = null;
let jobsReadyAt = 0;
let matchReadyCache = null;
let matchReadyAt = 0;
const TTL = 60_000;

async function colReady(pool, table, column, getV, getAt, set) {
  const now = Date.now();
  const v = getV();
  const at = getAt();
  if (v != null && now - at < TTL) return v;
  if (!pool) {
    set(false, now);
    return false;
  }
  try {
    if (!(await tableExists(pool, table))) {
      set(false, now);
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1 AND column_name=$2 LIMIT 1`,
      [table, column],
    );
    const ok = rows.length > 0;
    set(ok, now);
    return ok;
  } catch {
    set(false, now);
    return false;
  }
}

export async function closeoutJobsColumnsReady(pool = getRemoteConfigPool()) {
  const tn = await firstExistingListingTable(pool, 'mobile_jobs_auction', 'mobile_jobs_closeout');
  if (!tn) {
    jobsReadyCache = false;
    jobsReadyAt = Date.now();
    return false;
  }
  return colReady(
    pool,
    tn,
    'status_enum',
    () => jobsReadyCache,
    () => jobsReadyAt,
    (v, at) => {
      jobsReadyCache = v;
      jobsReadyAt = at;
    },
  );
}

export async function closeoutMatchColumnsReady(pool = getRemoteConfigPool()) {
  const tn = await firstExistingListingTable(
    pool,
    'mobile_jobs_auction_match',
    'mobile_jobs_closeout_match',
  );
  if (!tn) {
    matchReadyCache = false;
    matchReadyAt = Date.now();
    return false;
  }
  return colReady(
    pool,
    tn,
    'origin_id',
    () => matchReadyCache,
    () => matchReadyAt,
    (v, at) => {
      matchReadyCache = v;
      matchReadyAt = at;
    },
  );
}
