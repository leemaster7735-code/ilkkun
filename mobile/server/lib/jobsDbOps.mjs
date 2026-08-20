import {
  getRemoteConfigPool,
  jobFromPgRow,
  tableExists,
  useMobileJobsIsolationStorage,
  useMobileJobsByMenuStorage,
  useLegacyJobsTableStorage,
} from './dbUtils.mjs';
import { resolvePhysicalJobsTable } from './listingTableResolve.mjs';
import { jobToMenuKey, assertJobsIsolationTable, allJobsIsolationTables } from './jobToMenuKey.mjs';
import { equivalentIsolationTables } from './menuCanonical.mjs';
import { normalizeJob } from './jobUtils.mjs';
import { nowIso } from './commonUtils.mjs';
import { enrichErrandJobGeocode } from './geocode/errandGeocodeEnrich.mjs';
import { isJobSoftDeleted, markJobSoftDeleted } from './jobsSoftDelete.mjs';
import { isRecruitLiveMatchChannelRow } from './recruitUiCanonical.mjs';
import {
  errandJobsGeoColumnsReady,
  projectErrandJobGeoColumns,
  queryErrandJobRowWithGeo,
} from './errand/errandJobsGeoColumns.mjs';
import {
  errandMatchGeoColumnsReady,
  projectErrandMatchColumns,
} from './errand/errandMatchGeoColumns.mjs';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
  recruitJobsColumnsReady,
  recruitMatchColumnsReady,
} from './recruit/recruitJobsColumns.mjs';
import {
  projectSearchJobColumns,
  projectSearchMatchColumns,
  searchJobsColumnsReady,
  searchMatchColumnsReady,
} from './search/searchJobsColumns.mjs';
import {
  dailyJobsColumnsReady,
  dailyMatchColumnsReady,
  projectDailyJobColumns,
  projectDailyMatchColumns,
} from './daily/dailyJobsColumns.mjs';
import {
  albaJobsColumnsReady,
  albaMatchColumnsReady,
  projectAlbaJobColumns,
  projectAlbaMatchColumns,
} from './alba/albaJobsColumns.mjs';
import {
  storeTransferJobsColumnsReady,
  storeTransferMatchColumnsReady,
  projectStoreTransferJobColumns,
  projectStoreTransferMatchColumns,
} from './storeTransfer/storeTransferJobsColumns.mjs';
import {
  closeoutJobsColumnsReady,
  closeoutMatchColumnsReady,
  projectCloseoutJobColumns,
  projectCloseoutMatchColumns,
} from './closeout/closeoutJobsColumns.mjs';

const jobsStorageDeps = { getRemoteConfigPool };

const PG_UNDEFINED_TABLE = '42P01';

async function queryTableMaybeMissing(queryable, sql, params) {
  try {
    return params === undefined ? await queryable.query(sql) : await queryable.query(sql, params);
  } catch (e) {
    if (e?.code === PG_UNDEFINED_TABLE) return { rows: [] };
    throw e;
  }
}

/** 채용 4메뉴 + 부동산 + 상품판매 원글 — 동일 핫필드 컬럼 이중 쓰기 */
const RECRUIT_STYLE_ORIGIN_UPSERT = {
  mobile_jobs_guin: { ready: recruitJobsColumnsReady, project: projectRecruitJobColumns },
  mobile_jobs_recruit: { ready: recruitJobsColumnsReady, project: projectRecruitJobColumns },
  mobile_jobs_gujik: { ready: searchJobsColumnsReady, project: projectSearchJobColumns },
  mobile_jobs_search: { ready: searchJobsColumnsReady, project: projectSearchJobColumns },
  mobile_jobs_daily: { ready: dailyJobsColumnsReady, project: projectDailyJobColumns },
  mobile_jobs_alba: { ready: albaJobsColumnsReady, project: projectAlbaJobColumns },
  mobile_jobs_store: {
    ready: storeTransferJobsColumnsReady,
    project: projectStoreTransferJobColumns,
  },
  mobile_jobs_store_transfer: {
    ready: storeTransferJobsColumnsReady,
    project: projectStoreTransferJobColumns,
  },
  mobile_jobs_auction: { ready: closeoutJobsColumnsReady, project: projectCloseoutJobColumns },
  mobile_jobs_closeout: { ready: closeoutJobsColumnsReady, project: projectCloseoutJobColumns },
};

/** 채용 4메뉴 + 부동산 + 상품판매 MH */
const RECRUIT_STYLE_MATCH_UPSERT = {
  mobile_jobs_guin_match: { ready: recruitMatchColumnsReady, project: projectRecruitMatchColumns },
  mobile_jobs_recruit_match: { ready: recruitMatchColumnsReady, project: projectRecruitMatchColumns },
  mobile_jobs_gujik_match: { ready: searchMatchColumnsReady, project: projectSearchMatchColumns },
  mobile_jobs_search_match: { ready: searchMatchColumnsReady, project: projectSearchMatchColumns },
  mobile_jobs_daily_match: { ready: dailyMatchColumnsReady, project: projectDailyMatchColumns },
  mobile_jobs_alba_match: { ready: albaMatchColumnsReady, project: projectAlbaMatchColumns },
  mobile_jobs_store_match: {
    ready: storeTransferMatchColumnsReady,
    project: projectStoreTransferMatchColumns,
  },
  mobile_jobs_store_transfer_match: {
    ready: storeTransferMatchColumnsReady,
    project: projectStoreTransferMatchColumns,
  },
  mobile_jobs_auction_match: {
    ready: closeoutMatchColumnsReady,
    project: projectCloseoutMatchColumns,
  },
  mobile_jobs_closeout_match: {
    ready: closeoutMatchColumnsReady,
    project: projectCloseoutMatchColumns,
  },
};

async function matchTablesWithOriginIdReady(pool) {
  const pairs = [
    ['mobile_jobs_errand_match', errandMatchGeoColumnsReady],
    ['mobile_jobs_guin_match', recruitMatchColumnsReady],
    ['mobile_jobs_recruit_match', recruitMatchColumnsReady],
    ['mobile_jobs_gujik_match', searchMatchColumnsReady],
    ['mobile_jobs_search_match', searchMatchColumnsReady],
    ['mobile_jobs_daily_match', dailyMatchColumnsReady],
    ['mobile_jobs_alba_match', albaMatchColumnsReady],
    ['mobile_jobs_store_match', storeTransferMatchColumnsReady],
    ['mobile_jobs_store_transfer_match', storeTransferMatchColumnsReady],
    ['mobile_jobs_auction_match', closeoutMatchColumnsReady],
    ['mobile_jobs_closeout_match', closeoutMatchColumnsReady],
  ];
  const ready = new Set();
  for (const [tn, fn] of pairs) {
    try {
      if (await fn(pool)) ready.add(tn);
    } catch {
      /* ignore */
    }
  }
  return ready;
}

/** @param {string} tn @param {Set<string>} readySet @param {boolean} anyArray */
export function originIdPred(tn, readySet, anyArray) {
  if (readySet.has(tn)) {
    return anyArray
      ? `COALESCE(origin_id, body->>'matchOriginId') = ANY($1::text[])`
      : `COALESCE(origin_id, body->>'matchOriginId') = $1`;
  }
  return anyArray
    ? `body->>'matchOriginId' = ANY($1::text[])`
    : `body->>'matchOriginId' = $1`;
}

/** MH 테이블별 origin_id 컬럼 준비 여부 (DELETE/조회 폴백용) */
export async function getMatchTablesWithOriginIdReady(pool = getRemoteConfigPool()) {
  return matchTablesWithOriginIdReady(pool);
}

async function upsertRecruitStyleOriginRow(client, table, id, bodyJson, body, pool) {
  const cfg = RECRUIT_STYLE_ORIGIN_UPSERT[table];
  if (!cfg || !(await cfg.ready(pool))) return false;
  assertJobsIsolationTable(table);
  const g = cfg.project(body);
  await client.query(
    `INSERT INTO ${table} (
       id, body, updated_at,
       status_enum, author_login_id, is_deleted,
       region_code, job_type, lat, lng,
       listing_deadline_at, geom
     ) VALUES (
       $1, $2::jsonb, now(),
       $3, $4, $5,
       $6, $7, $8, $9,
       $10,
       CASE WHEN $8::float8 IS NOT NULL AND $9::float8 IS NOT NULL
         THEN ST_SetSRID(ST_MakePoint($9::float8, $8::float8), 4326)::geography
         ELSE NULL END
     )
     ON CONFLICT (id) DO UPDATE SET
       body = EXCLUDED.body,
       updated_at = now(),
       status_enum = EXCLUDED.status_enum,
       author_login_id = EXCLUDED.author_login_id,
       is_deleted = EXCLUDED.is_deleted,
       region_code = EXCLUDED.region_code,
       job_type = EXCLUDED.job_type,
       lat = EXCLUDED.lat,
       lng = EXCLUDED.lng,
       listing_deadline_at = EXCLUDED.listing_deadline_at,
       geom = EXCLUDED.geom`,
    [
      id,
      bodyJson,
      g.statusEnum,
      g.authorLoginId,
      g.isDeleted,
      g.regionCode,
      g.jobType,
      g.lat,
      g.lng,
      g.listingDeadlineAt,
    ],
  );
  return true;
}

async function upsertRecruitStyleMatchRow(client, table, id, bodyJson, body, pool) {
  const cfg = RECRUIT_STYLE_MATCH_UPSERT[table];
  if (!cfg || !(await cfg.ready(pool))) return false;
  assertJobsIsolationTable(table);
  const g = cfg.project(body);
  await client.query(
    `INSERT INTO ${table} (
       id, body, updated_at,
       origin_id, requester_login_id, poster_login_id,
       status_enum, hide_from_match_list
     ) VALUES (
       $1, $2::jsonb, now(),
       $3, $4, $5,
       $6, $7
     )
     ON CONFLICT (id) DO UPDATE SET
       body = EXCLUDED.body,
       updated_at = now(),
       origin_id = EXCLUDED.origin_id,
       requester_login_id = EXCLUDED.requester_login_id,
       poster_login_id = EXCLUDED.poster_login_id,
       status_enum = EXCLUDED.status_enum,
       hide_from_match_list = EXCLUDED.hide_from_match_list`,
    [
      id,
      bodyJson,
      g.originId,
      g.requesterLoginId,
      g.posterLoginId,
      g.statusEnum,
      g.hideFromMatchList,
    ],
  );
  return true;
}

function normListingReceiptKey(raw) {
  return String(raw || '').trim().toUpperCase();
}

/** 격리 테이블만 쓸 때 legacy `jobs` 도 함께 맞춤 — 기동 backfill 이 삭제분을 되살리지 않게 */
async function mirrorJobBodyToLegacyJobsTable(job, queryable) {
  const pool = getRemoteConfigPool();
  if (!pool || !queryable || !job || typeof job !== 'object') return false;
  const id = String(job.id || '').trim();
  if (!id) return false;
  try {
    if (!(await tableExists(pool, 'jobs'))) return false;
    await queryable.query(
      `INSERT INTO jobs (id, body, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (id) DO UPDATE
         SET body = EXCLUDED.body, updated_at = now()`,
      [id, JSON.stringify(job)],
    );
    return true;
  } catch (e) {
    console.warn('[mirrorJobBodyToLegacyJobsTable]', id, e?.message || e);
    return false;
  }
}

async function purgeJobIdFromLegacyJobsTable(jobId, queryable) {
  const pool = getRemoteConfigPool();
  const id = String(jobId || '').trim();
  if (!pool || !queryable || !id) return false;
  try {
    if (!(await tableExists(pool, 'jobs'))) return false;
    await queryable.query('DELETE FROM jobs WHERE id = $1', [id]);
    return true;
  } catch (e) {
    console.warn('[purgeJobIdFromLegacyJobsTable]', id, e?.message || e);
    return false;
  }
}

/**
 * 접수번호·연결 MH·원글 id 로 격리 테이블 전체에서 삭제 대상 행 수집.
 * @param {string} receiptNorm
 * @param {Set<string>} [seedOriginIds]
 * @returns {Promise<Map<string, Record<string, unknown>>>}
 */
async function collectPgRowsForListingReceipt(receiptNorm, seedOriginIds = new Set()) {
  const byId = new Map();
  const pool = getRemoteConfigPool();
  if (!pool || !receiptNorm) return byId;

  const absorb = (pgRows) => {
    for (const dbRow of pgRows) {
      const row = jobFromPgRow(dbRow, { includeDeleted: true });
      const id = String(row?.id || dbRow?.id || '').trim();
      if (!id || byId.has(id)) continue;
      byId.set(id, dbRow);
    }
  };

  const receiptSql = `UPPER(TRIM(body->>'listingReceiptNo')) = $1`;

  if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
    for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
      const { rows: pgRows } = await queryTableMaybeMissing(
        pool,
        `SELECT id, body, updated_at FROM ${tn} WHERE ${receiptSql}`,
        [receiptNorm],
      );
      absorb(pgRows);
    }
  } else if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
    const { rows: pgRows } = await pool.query(
      `SELECT menu_key, id, body, updated_at FROM mobile_jobs_by_menu WHERE ${receiptSql}`,
      [receiptNorm],
    );
    absorb(pgRows);
  } else if (await useLegacyJobsTableStorage(jobsStorageDeps)) {
    const { rows: pgRows } = await pool.query(
      `SELECT id, body, updated_at FROM jobs WHERE ${receiptSql}`,
      [receiptNorm],
    );
    absorb(pgRows);
  }

  const originIds = new Set(seedOriginIds);
  for (const dbRow of byId.values()) {
    const row = jobFromPgRow(dbRow, { includeDeleted: true });
    if (!row) continue;
    if (row.isMatchHistory !== true) originIds.add(String(row.id || '').trim());
    const oid = String(row.matchOriginId || '').trim();
    if (oid) originIds.add(oid);
  }

  const linkedIds = [...originIds].filter(Boolean);
  if (linkedIds.length && (await useMobileJobsIsolationStorage(jobsStorageDeps))) {
    const originReady = await matchTablesWithOriginIdReady(pool);
    for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
      const originPred = originIdPred(tn, originReady, true);
      const { rows: pgRows } = await queryTableMaybeMissing(
        pool,
        `SELECT id, body, updated_at FROM ${tn}
         WHERE id = ANY($1::text[]) OR ${originPred}`,
        [linkedIds],
      );
      absorb(pgRows);
    }
  }

  return byId;
}

/** 동일 id 가 여러 격리 테이블에 남아 있으면 라이브 목록이 다른 테이블에서 다시 보임 — 유령 행 제거 */
async function purgeJobIdFromOtherIsolationTables(jobId, keepTable, clientOpt) {
  const id = String(jobId || '').trim();
  if (!id) return;
  const pool = getRemoteConfigPool();
  if (!pool) return;
  if (!(await useMobileJobsIsolationStorage(jobsStorageDeps))) return;
  const ownsClient = !clientOpt;
  const client = clientOpt || (await pool.connect());
  const keep = equivalentIsolationTables(keepTable);
  try {
    for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
      if (keep.has(tn)) continue;
      await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [id]);
    }
  } finally {
    if (ownsClient) client.release();
  }
}

/**
 * 접수번호 기준 — 격리 테이블 전체·연결 MH 포함 soft delete (관리자·모바일 삭제 연쇄).
 * @param {string} receiptRaw
 * @returns {Promise<number>}
 */
export async function softDeleteJobsByListingReceipt(receiptRaw) {
  const receiptNorm = normListingReceiptKey(receiptRaw);
  if (!receiptNorm) return 0;
  const byId = await collectPgRowsForListingReceipt(receiptNorm);
  if (!byId.size) return 0;

  let touched = 0;
  for (const dbRow of byId.values()) {
    const row = jobFromPgRow(dbRow, { includeDeleted: true });
    if (!row) continue;
    if (isJobSoftDeleted(row)) continue;
    const merged = normalizeJob(markJobSoftDeleted(row));
    const mk = jobToMenuKey(row);
    await upsertJobToPostgres(merged, { oldMenuKey: mk });
    await purgeJobIdFromOtherIsolationTables(
      String(row.id || '').trim(),
      await resolvePhysicalJobsTable(mk),
    );
    await mirrorJobBodyToLegacyJobsTable(merged, pool);
    touched += 1;
  }
  return touched;
}

/**
 * @deprecated 전체 `mobile_jobs_unified_v` UNION 스캔. 메뉴별 격리 환경에서는
 * 모든 isolation 테이블을 UNION으로 읽어 성능/격리 이슈가 있습니다.
 * 목록 조회는 `readJobsListNarrow`, 단건은 `readJobByIdFromPostgres`를 사용하세요.
 */
export async function readJobsFromPostgres(opts = {}) {
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
    const { rows } = await pool.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_unified_v
       ORDER BY updated_at DESC, menu_key ASC, id DESC`,
    );
    const out = [];
    for (const row of rows) {
      const j = jobFromPgRow(row, opts);
      if (!j) continue;
      if (!j.page || String(j.page).trim() === '') j.page = String(row.menu_key || '');
      out.push(j);
    }
    return out;
  }
  if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
    const { rows } = await pool.query(
      `SELECT menu_key, id, body, updated_at
       FROM mobile_jobs_by_menu
       ORDER BY updated_at DESC, menu_key ASC, id DESC`,
    );
    const out = [];
    for (const row of rows) {
      const j = jobFromPgRow(row, opts);
      if (!j) continue;
      if (!j.page || String(j.page).trim() === '') j.page = String(row.menu_key || '');
      out.push(j);
    }
    return out;
  }
  const { rows } = await pool.query('SELECT id, body, updated_at FROM jobs ORDER BY updated_at DESC, id DESC');
  const out = [];
  for (const row of rows) {
    const j = jobFromPgRow(row, opts);
    if (j) out.push(j);
  }
  return out;
}

async function writeJobsToIsolationTables(client, arr, base) {
  for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
    await queryTableMaybeMissing(client, `DELETE FROM ${tn}`);
  }
  for (let i = 0; i < arr.length; i++) {
    const job = arr[i];
    if (!job || typeof job !== 'object') continue;
    const id = String(job.id || '').trim();
    if (!id) continue;
    const menuKey = jobToMenuKey(job);
    const tableName = await resolvePhysicalJobsTable(menuKey);
    await client.query(
      `INSERT INTO ${tableName} (id, body, updated_at)
       VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))`,
      [id, JSON.stringify(job), base - i],
    );
  }
}

async function writeJobsToByMenuTable(client, arr, base) {
  await client.query('DELETE FROM mobile_jobs_by_menu');
  for (let i = 0; i < arr.length; i++) {
    const job = arr[i];
    if (!job || typeof job !== 'object') continue;
    const id = String(job.id || '').trim();
    if (!id) continue;
    const menuKey = jobToMenuKey(job);
    await client.query(
      'INSERT INTO mobile_jobs_by_menu (menu_key, id, body, updated_at) VALUES ($1, $2, $3::jsonb, to_timestamp($4 / 1000.0))',
      [menuKey, id, JSON.stringify(job), base - i],
    );
  }
}

async function writeJobsToLegacyJobsTable(client, arr, base) {
  await client.query('DELETE FROM jobs');
  for (let i = 0; i < arr.length; i++) {
    const job = arr[i];
    if (!job || typeof job !== 'object') continue;
    const id = String(job.id || '').trim();
    if (!id) continue;
    await client.query(
      'INSERT INTO jobs (id, body, updated_at) VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))',
      [id, JSON.stringify(job), base - i],
    );
  }
}

/**
 * @deprecated 전체 테이블 교체(DELETE+INSERT) 함수. 메뉴별 격리 환경에서는
 * 모든 isolation 테이블을 한 번에 비우고 다시 쓰므로 데이터 손실 위험이 있습니다.
 * 단건 CRUD는 `upsertJobToPostgres` / `deleteJobFromPostgres` / `softDeleteJobFromPostgres` 를 사용하세요.
 * 현재 legitimate 호출처: `purgeAllMobileData`(전체 초기화) 뿐입니다.
 */
export async function writeJobsToPostgres(list) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[jobs] PostgreSQL pool 없음');
  const arr = Array.isArray(list) ? list : [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const base = Date.now();

    const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);

    if (isolation) {
      await writeJobsToIsolationTables(client, arr, base);
    } else if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
      await writeJobsToByMenuTable(client, arr, base);
      if (await useLegacyJobsTableStorage(jobsStorageDeps)) {
        await writeJobsToLegacyJobsTable(client, arr, base);
      }
    } else {
      await writeJobsToLegacyJobsTable(client, arr, base);
    }

    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

/** 모든 jobs 격리 테이블(메뉴별) 목록 — 캐노니컬·레거시 이름 모두. 없는 테이블은 쿼리 시 스킵 */
export const MOBILE_JOBS_ISOLATION_TABLES = allJobsIsolationTables();

const MATCH_HISTORY_TABLES = MOBILE_JOBS_ISOLATION_TABLES.filter((tn) => tn.includes('_match'));

/**
 * 원글 id 기준 연결 MH id — 관리자 DELETE 시 전체 `readJobsFromPostgres` 스캔 대신 사용.
 * @param {string} originId
 * @returns {Promise<string[]>}
 */
export async function readMatchHistoryIdsByOriginFromPostgres(originId) {
  const oid = String(originId || '').trim();
  if (!oid) return [];
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  const ids = new Set();
  try {
    if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
      const originReady = await matchTablesWithOriginIdReady(pool);
      for (const tn of MATCH_HISTORY_TABLES) {
        try {
          const originPred = originIdPred(tn, originReady, false);
          const { rows } = await pool.query(`SELECT id FROM ${tn} WHERE ${originPred}`, [oid]);
          for (const row of rows) {
            const id = String(row?.id || '').trim();
            if (id) ids.add(id);
          }
        } catch (e) {
          if (e?.code !== '42P01') throw e;
        }
      }
      return [...ids];
    }
    if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
      const { rows } = await pool.query(
        `SELECT id FROM mobile_jobs_by_menu
         WHERE body->>'matchOriginId' = $1 AND body->>'isMatchHistory' = 'true'`,
        [oid],
      );
      for (const row of rows) {
        const id = String(row?.id || '').trim();
        if (id) ids.add(id);
      }
      return [...ids];
    }
    const { rows } = await pool.query(
      `SELECT id FROM jobs
       WHERE body->>'matchOriginId' = $1 AND body->>'isMatchHistory' = 'true'`,
      [oid],
    );
    for (const row of rows) {
      const id = String(row?.id || '').trim();
      if (id) ids.add(id);
    }
  } catch (e) {
    console.warn('[readMatchHistoryIdsByOriginFromPostgres]', oid, e?.message || e);
  }
  return [...ids];
}

/** 단건 UPSERT — 단일 PATCH/POST 호출이 전체 jobs 행을 DELETE+INSERT 하지 않도록.
 *  - legacy `jobs` 테이블, `mobile_jobs_by_menu`, 격리 테이블 (`mobile_jobs_<menu>`) 중
 *    활성화된 것에 대해 단건만 UPSERT (id 충돌 시 갱신).
 *  - 메뉴 키가 바뀌었을 수도 있으므로, 격리 모드/by_menu 모드에서는 다른 메뉴의 같은 id 행을 먼저 정리.
 */
export async function upsertJobToPostgres(job, opts = {}) {
  if (!job || typeof job !== 'object') return;
  const id = String(job.id || '').trim();
  if (!id) return;
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[jobs] PostgreSQL pool 없음');
  const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
  const byMenu = isolation ? false : await useMobileJobsByMenuStorage(jobsStorageDeps);
  const legacyJobs = isolation || byMenu ? false : await useLegacyJobsTableStorage(jobsStorageDeps);
  const menuKey = opts.menuKey || jobToMenuKey(job);
  const targetIsolationTable = await resolvePhysicalJobsTable(menuKey);
  const body = opts.skipGeocodeEnrich ? job : await enrichErrandJobGeocode(job);
  const bodyJson = JSON.stringify(body);
  const externalClient = opts.client;
  const client = externalClient || (await pool.connect());
  const ownsClient = !externalClient;
  try {
    if (ownsClient) await client.query('BEGIN');
    if (isolation) {
      // 메뉴 키가 변경된 경우에만 다른 테이블 정리 (독립성 보장)
      if (opts.oldMenuKey && opts.oldMenuKey !== menuKey) {
        const keep = equivalentIsolationTables(targetIsolationTable);
        for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
          if (keep.has(tn)) continue;
          await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [id]);
        }
      }
      if (targetIsolationTable === 'mobile_jobs_errand' && (await errandJobsGeoColumnsReady(pool))) {
        const g = projectErrandJobGeoColumns(body);
        await client.query(
          `INSERT INTO mobile_jobs_errand (
             id, body, updated_at,
             dep_lat, dep_lng, dest_lat, dest_lng,
             status_enum, errand_status, listing_deadline_at,
             dep_geom, dest_geom
           ) VALUES (
             $1, $2::jsonb, now(),
             $3, $4, $5, $6,
             $7, $8, $9,
             CASE WHEN $3::float8 IS NOT NULL AND $4::float8 IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($4::float8, $3::float8), 4326)::geography
               ELSE NULL END,
             CASE WHEN $5::float8 IS NOT NULL AND $6::float8 IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($6::float8, $5::float8), 4326)::geography
               ELSE NULL END
           )
           ON CONFLICT (id) DO UPDATE SET
             body = EXCLUDED.body,
             updated_at = now(),
             dep_lat = EXCLUDED.dep_lat,
             dep_lng = EXCLUDED.dep_lng,
             dest_lat = EXCLUDED.dest_lat,
             dest_lng = EXCLUDED.dest_lng,
             status_enum = EXCLUDED.status_enum,
             errand_status = EXCLUDED.errand_status,
             listing_deadline_at = EXCLUDED.listing_deadline_at,
             dep_geom = EXCLUDED.dep_geom,
             dest_geom = EXCLUDED.dest_geom`,
          [
            id,
            bodyJson,
            g.depLat,
            g.depLng,
            g.destLat,
            g.destLng,
            g.statusEnum,
            g.errandStatus,
            g.listingDeadlineAt,
          ],
        );
      } else if (
        targetIsolationTable === 'mobile_jobs_errand_match' &&
        (await errandMatchGeoColumnsReady(pool))
      ) {
        const g = projectErrandMatchColumns(body);
        await client.query(
          `INSERT INTO mobile_jobs_errand_match (
             id, body, updated_at,
             origin_id, requester_login_id, poster_login_id,
             status_enum, errand_status,
             dep_lat, dep_lng, dest_lat, dest_lng,
             listing_deadline_at, hide_from_match_list,
             dep_geom, dest_geom
           ) VALUES (
             $1, $2::jsonb, now(),
             $3, $4, $5,
             $6, $7,
             $8, $9, $10, $11,
             $12, $13,
             CASE WHEN $8::float8 IS NOT NULL AND $9::float8 IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($9::float8, $8::float8), 4326)::geography
               ELSE NULL END,
             CASE WHEN $10::float8 IS NOT NULL AND $11::float8 IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($11::float8, $10::float8), 4326)::geography
               ELSE NULL END
           )
           ON CONFLICT (id) DO UPDATE SET
             body = EXCLUDED.body,
             updated_at = now(),
             origin_id = EXCLUDED.origin_id,
             requester_login_id = EXCLUDED.requester_login_id,
             poster_login_id = EXCLUDED.poster_login_id,
             status_enum = EXCLUDED.status_enum,
             errand_status = EXCLUDED.errand_status,
             dep_lat = EXCLUDED.dep_lat,
             dep_lng = EXCLUDED.dep_lng,
             dest_lat = EXCLUDED.dest_lat,
             dest_lng = EXCLUDED.dest_lng,
             listing_deadline_at = EXCLUDED.listing_deadline_at,
             hide_from_match_list = EXCLUDED.hide_from_match_list,
             dep_geom = EXCLUDED.dep_geom,
             dest_geom = EXCLUDED.dest_geom`,
          [
            id,
            bodyJson,
            g.originId,
            g.requesterLoginId,
            g.posterLoginId,
            g.statusEnum,
            g.errandStatus,
            g.depLat,
            g.depLng,
            g.destLat,
            g.destLng,
            g.listingDeadlineAt,
            g.hideFromMatchList,
          ],
        );
      } else if (await upsertRecruitStyleOriginRow(client, targetIsolationTable, id, bodyJson, body, pool)) {
        /* recruit/search/daily/alba origin dual-write */
      } else if (await upsertRecruitStyleMatchRow(client, targetIsolationTable, id, bodyJson, body, pool)) {
        /* recruit/search/daily/alba MH dual-write */
      } else {
        await client.query(
          `INSERT INTO ${targetIsolationTable} (id, body, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (id) DO UPDATE
             SET body = EXCLUDED.body, updated_at = now()`,
          [id, bodyJson],
        );
      }
    }
    if (byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu WHERE id = $1', [id]);
      await client.query(
        `INSERT INTO mobile_jobs_by_menu (menu_key, id, body, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (menu_key, id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [menuKey, id, bodyJson],
      );
    }
    if (legacyJobs) {
      await client.query(
        `INSERT INTO jobs (id, body, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (id) DO UPDATE
           SET body = EXCLUDED.body, updated_at = now()`,
        [id, bodyJson],
      );
    }
    if (ownsClient) await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    if (ownsClient) client.release();
  }
}

/** 단건 Soft Delete — DELETE 대신 JSONB body.isDeleted 갱신(락·유령 목록 방지) */
export async function softDeleteJobFromPostgres(id) {
  const jobId = String(id || '').trim();
  if (!jobId) return 0;
  const pool = getRemoteConfigPool();
  if (!pool) return 0;

  const byId = new Map();
  const absorb = (pgRows) => {
    for (const dbRow of pgRows) {
      const row = jobFromPgRow(dbRow, { includeDeleted: true });
      const rid = String(row?.id || dbRow?.id || '').trim();
      if (!rid || byId.has(rid)) continue;
      byId.set(rid, dbRow);
    }
  };

  try {
    if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
      /** 개별 격리 테이블 순회 — UNION VIEW 스캔보다 빠르고 안정적 */
      const originReady = await matchTablesWithOriginIdReady(pool);
      for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
        const originPred = originIdPred(tn, originReady, false);
        const { rows: pgRows } = await pool.query(
          `SELECT id, body, updated_at
           FROM ${tn}
           WHERE id = $1 OR ${originPred}`,
          [jobId],
        );
        absorb(pgRows);
      }
    } else if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
      const { rows: pgRows } = await pool.query(
        `SELECT menu_key, id, body, updated_at
         FROM mobile_jobs_by_menu
         WHERE id = $1 OR body->>'matchOriginId' = $1`,
        [jobId],
      );
      absorb(pgRows);
    } else {
      const { rows: pgRows } = await pool.query(
        `SELECT id, body, updated_at
         FROM jobs
         WHERE id = $1 OR body->>'matchOriginId' = $1`,
        [jobId],
      );
      absorb(pgRows);
    }
  } catch (dbErr) {
    console.warn('[softDeleteJobFromPostgres] Targeted query failed', dbErr);
    return 0;
  }

  const receiptNorms = new Set();
  const seedOriginIds = new Set([jobId]);
  for (const dbRow of byId.values()) {
    const row = jobFromPgRow(dbRow, { includeDeleted: true });
    if (!row) continue;
    const rc = normListingReceiptKey(row.listingReceiptNo);
    if (rc) receiptNorms.add(rc);
    if (row.isMatchHistory !== true) seedOriginIds.add(String(row.id || '').trim());
    const oid = String(row.matchOriginId || '').trim();
    if (oid) seedOriginIds.add(oid);
  }

  for (const receiptNorm of receiptNorms) {
    const siblingRows = await collectPgRowsForListingReceipt(receiptNorm, seedOriginIds);
    for (const [rid, dbRow] of siblingRows) {
      if (!byId.has(rid)) byId.set(rid, dbRow);
    }
  }

  let touched = 0;
  for (const dbRow of byId.values()) {
    const row = jobFromPgRow(dbRow, { includeDeleted: true });
    if (!row) continue;
    if (isJobSoftDeleted(row)) continue;
    const merged = normalizeJob(markJobSoftDeleted(row));
    const mk = jobToMenuKey(row);
    await upsertJobToPostgres(merged, { oldMenuKey: mk });
    await purgeJobIdFromOtherIsolationTables(
      String(row.id || '').trim(),
      await resolvePhysicalJobsTable(mk),
    );
    await mirrorJobBodyToLegacyJobsTable(merged, pool);
    touched += 1;
  }
  return touched;
}

export async function readJobByIdFromPostgres(jobId, opts = {}) {
  const id = String(jobId || '').trim();
  if (!id) return null;
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const q = opts.client || pool;
  const readRow = async (tn) => {
    const useGeo =
      tn === 'mobile_jobs_errand' || tn === 'mobile_jobs_errand_match';
    if (useGeo) {
      return queryErrandJobRowWithGeo(q, tn, id, { forUpdate: !!opts.forUpdate });
    }
    const lock = opts.forUpdate ? ' FOR UPDATE' : '';
    const { rows } = await q.query(
      `SELECT id, body, updated_at FROM ${tn} WHERE id = $1 LIMIT 1${lock}`,
      [id],
    );
    return rows[0] || null;
  };
  try {
    if (await useMobileJobsIsolationStorage(jobsStorageDeps)) {
      if (opts.menuKey) {
        const tn = await resolvePhysicalJobsTable(opts.menuKey);
        try {
          const row = await readRow(tn);
          return row ? jobFromPgRow(row, opts) : null;
        } catch (e) {
          if (e?.code === PG_UNDEFINED_TABLE) return null;
          throw e;
        }
      }
      /** menuKey 가 없을 때도 격리 테이블을 순회 — UNION VIEW 스캔보다 빠름 */
      for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
        try {
          const row = await readRow(tn);
          if (row) return jobFromPgRow(row, opts);
        } catch (e) {
          if (e?.code === PG_UNDEFINED_TABLE) continue;
          throw e;
        }
      }
      return null;
    }
    if (await useMobileJobsByMenuStorage(jobsStorageDeps)) {
      const { rows } = await q.query(
        `SELECT menu_key, id, body, updated_at
         FROM mobile_jobs_by_menu
         WHERE id = $1
         LIMIT 1`,
        [id],
      );
      return rows[0] ? jobFromPgRow(rows[0], opts) : null;
    }
    const { rows } = await q.query(
      'SELECT id, body, updated_at FROM jobs WHERE id = $1 LIMIT 1',
      [id],
    );
    return rows[0] ? jobFromPgRow(rows[0], opts) : null;
  } catch (e) {
    console.error('[readJobByIdFromPostgres]', id, e);
    return null;
  }
}

/** 단건 DELETE — 활성화된 jobs 저장 테이블에서 한 행만 제거
 *  opts.menuKey 가 제공되면 해당 격리 테이블만 삭제(메뉴 독립).
 */
export async function deleteJobFromPostgres(id, opts = {}) {
  const jobId = String(id || '').trim();
  if (!jobId) return;
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[jobs] PostgreSQL pool 없음');
  const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
  const byMenu = isolation ? false : await useMobileJobsByMenuStorage(jobsStorageDeps);
  const legacyJobs = isolation || byMenu ? false : await useLegacyJobsTableStorage(jobsStorageDeps);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (isolation) {
      if (opts.menuKey) {
        const tn = await resolvePhysicalJobsTable(opts.menuKey);
        await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [jobId]);
      } else {
        for (const tn of MOBILE_JOBS_ISOLATION_TABLES) {
          await queryTableMaybeMissing(client, `DELETE FROM ${tn} WHERE id = $1`, [jobId]);
        }
      }
    }
    if (byMenu) {
      await client.query('DELETE FROM mobile_jobs_by_menu WHERE id = $1', [jobId]);
    }
    if (legacyJobs) {
      await client.query('DELETE FROM jobs WHERE id = $1', [jobId]);
    } else if (isolation || byMenu) {
      await purgeJobIdFromLegacyJobsTable(jobId, client);
    }
    await client.query('COMMIT');
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    client.release();
  }
}

function legacyRowMatchesDailyMenu(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.isMatchHistory === true) return false;
  const pay = String(body.payType || '').trim();
  const emp = String(body.employmentType || '').trim();
  const page = String(body.page || body.matchSourcePage || '').trim();
  if (emp === '아르바이트' || emp === '임시직') return false;
  return pay === '일당' || pay === '희망일당' || emp === '일당' || page === '일당';
}

function legacyRowMatchesAlbaMenu(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.isMatchHistory === true) return false;
  const pay = String(body.payType || '').trim();
  const emp = String(body.employmentType || '').trim();
  const page = String(body.page || body.matchSourcePage || '').trim();
  if (pay === '일당' || pay === '희망일당' || emp === '일당') return false;
  if (emp === '아르바이트') return true;
  if (emp === '임시직') return pay === '시급' || pay === '희망시급' || pay === '주급';
  return pay === '시급' || pay === '희망시급' || page === '아르바이트';
}

/**
 * 구직(search)·구인(recruit) 격리 테이블에 잘못 저장된 일당·아르바이트 원글을
 * 각 메뉴 격리 테이블로 이관(멱등 UPSERT).
 */
export async function backfillDailyAlbaIsolationRows() {
  const pool = getRemoteConfigPool();
  if (!pool) return { daily: 0, alba: 0 };
  const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
  if (!isolation) return { daily: 0, alba: 0 };

  const sourceTables = [
    'mobile_jobs_search',
    'mobile_jobs_gujik',
    'mobile_jobs_recruit',
    'mobile_jobs_guin',
  ];
  let daily = 0;
  let alba = 0;
  const client = await pool.connect();
  try {
    for (const src of sourceTables) {
      const q = await queryTableMaybeMissing(
        client,
        `SELECT id, body, updated_at FROM ${src} ORDER BY updated_at DESC LIMIT 512`,
      );
      for (const row of q.rows) {
        let body = row.body;
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body);
          } catch {
            continue;
          }
        }
        if (!body || typeof body !== 'object') continue;
        const id = String(row.id || body.id || '').trim();
        if (!id) continue;
        if (legacyRowMatchesDailyMenu(body)) {
          await client.query(
            `INSERT INTO mobile_jobs_daily (id, body, updated_at)
             VALUES ($1, $2::jsonb, COALESCE($3, now()))
             ON CONFLICT (id) DO UPDATE
               SET body = EXCLUDED.body,
                   updated_at = GREATEST(mobile_jobs_daily.updated_at, EXCLUDED.updated_at)`,
            [id, JSON.stringify(body), row.updated_at],
          );
          daily += 1;
        } else if (legacyRowMatchesAlbaMenu(body)) {
          await client.query(
            `INSERT INTO mobile_jobs_alba (id, body, updated_at)
             VALUES ($1, $2::jsonb, COALESCE($3, now()))
             ON CONFLICT (id) DO UPDATE
               SET body = EXCLUDED.body,
                   updated_at = GREATEST(mobile_jobs_alba.updated_at, EXCLUDED.updated_at)`,
            [id, JSON.stringify(body), row.updated_at],
          );
          alba += 1;
        }
      }
    }
    if (daily > 0 || alba > 0) {
      console.log('[jobs] backfillDailyAlbaIsolationRows', { daily, alba });
    }
    return { daily, alba };
  } finally {
    client.release();
  }
}

const RECRUIT_ISOLATION_MENU_KEYS = new Set(['guin', 'gujik', 'recruit', 'search', 'daily', 'alba']);

/**
 * legacy `jobs` 테이블에만 남은 구인·구직·일당·아르바이트 원글을 격리 테이블로 멱등 이관.
 * PC 관리자 실시간매칭 legacy 폴백 제거 후 모바일·관리자 SSOT 가 어긋나지 않게 합니다.
 */
export async function backfillRecruitIsolationFromLegacyJobs() {
  const pool = getRemoteConfigPool();
  if (!pool) return { synced: 0 };
  const isolation = await useMobileJobsIsolationStorage(jobsStorageDeps);
  if (!isolation) return { synced: 0 };

  let legacyExists = false;
  try {
    legacyExists = await tableExists(pool, 'jobs');
  } catch {
    return { synced: 0 };
  }
  if (!legacyExists) return { synced: 0 };

  let synced = 0;
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      `SELECT id, body, updated_at FROM jobs
       WHERE (body->>'isDeleted' IS NULL OR body->>'isDeleted' != 'true')
       ORDER BY updated_at DESC
       LIMIT 1024`,
    );
    for (const row of rows) {
      let body = row.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          continue;
        }
      }
      if (!body || typeof body !== 'object') continue;
      if (body.isMatchHistory === true) continue;
      if (!isRecruitLiveMatchChannelRow(body)) continue;
      const menuKey = jobToMenuKey(body);
      if (!RECRUIT_ISOLATION_MENU_KEYS.has(menuKey)) continue;
      const id = String(row.id || body.id || '').trim();
      if (!id) continue;
      const table = await resolvePhysicalJobsTable(menuKey);
      const existing = await queryTableMaybeMissing(
        client,
        `SELECT 1 FROM ${table} WHERE id = $1 LIMIT 1`,
        [id],
      );
      if (existing.rows.length > 0) continue;
      await client.query(
        `INSERT INTO ${table} (id, body, updated_at)
         VALUES ($1, $2::jsonb, COALESCE($3, now()))
         ON CONFLICT (id) DO NOTHING`,
        [id, JSON.stringify(body), row.updated_at],
      );
      synced += 1;
    }
  } finally {
    client.release();
  }
  if (synced > 0) {
    console.log('[jobs] backfillRecruitIsolationFromLegacyJobs', { synced });
  }
  return { synced };
}
