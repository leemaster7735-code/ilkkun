/**
 * mobile_jobs_daily / mobile_jobs_daily_match — 027/028 동일 핫필드 매핑.
 * 마이그레이션: server/migrations/029_daily_jobs_columns.sql
 */
import { getRemoteConfigPool, tableExists } from '../dbUtils.mjs';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
} from '../recruit/recruitJobsColumns.mjs';

export const projectDailyJobColumns = projectRecruitJobColumns;
export const projectDailyMatchColumns = projectRecruitMatchColumns;

let jobsReadyCache = null;
let jobsReadyAt = 0;
let matchReadyCache = null;
let matchReadyAt = 0;
const TTL = 60_000;

async function colReady(pool, table, column, getCache, setCache) {
  const now = Date.now();
  const c = getCache();
  if (c.value != null && now - c.at < TTL) return c.value;
  if (!pool) {
    setCache(false, now);
    return false;
  }
  try {
    if (!(await tableExists(pool, table))) {
      setCache(false, now);
      return false;
    }
    const { rows } = await pool.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1 AND column_name=$2 LIMIT 1`,
      [table, column],
    );
    const ok = rows.length > 0;
    setCache(ok, now);
    return ok;
  } catch {
    setCache(false, now);
    return false;
  }
}

export async function dailyJobsColumnsReady(pool = getRemoteConfigPool()) {
  return colReady(
    pool,
    'mobile_jobs_daily',
    'status_enum',
    () => ({ value: jobsReadyCache, at: jobsReadyAt }),
    (v, at) => {
      jobsReadyCache = v;
      jobsReadyAt = at;
    },
  );
}

export async function dailyMatchColumnsReady(pool = getRemoteConfigPool()) {
  return colReady(
    pool,
    'mobile_jobs_daily_match',
    'origin_id',
    () => ({ value: matchReadyCache, at: matchReadyAt }),
    (v, at) => {
      matchReadyCache = v;
      matchReadyAt = at;
    },
  );
}
