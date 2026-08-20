import pg from 'pg';

/**
 * DB/환경 관련 순수 헬퍼.
 */

let remoteConfigPgPool = null;
let poolResetInFlight = null;

const PG_TRANSIENT_CODES = new Set([
  '57P01',
  '57P02',
  '57P03',
  '08006',
  '08003',
  '08000',
  '53300',
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ENOTFOUND',
]);

/** idle client / 네트워크 끊김 등 — 풀 재생성·1회 재시도 대상 */
export function isPgTransientConnectionError(err) {
  if (!err) return false;
  const code = String(err.code || '').trim();
  if (code === '57014') return false;
  if (PG_TRANSIENT_CODES.has(code)) return true;
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes('connection terminated') ||
    msg.includes('terminating connection') ||
    msg.includes('server closed the connection') ||
    msg.includes('connection reset') ||
    msg.includes('broken pipe') ||
    msg.includes('socket hang up') ||
    msg.includes('client has encountered a connection error')
  );
}

function clearJobsStorageModeCache() {
  mobileJobsIsolationMode = null;
  mobileJobsByMenuMode = null;
  mobileJobsLegacyTableMode = null;
}

function buildPgPoolOptions(connectionString) {
  const max = Math.max(2, Math.min(Number(process.env.ILKKUN_PG_POOL_MAX || 10), 30));
  return {
    connectionString: buildPoolConnectionString(connectionString),
    max,
    idleTimeoutMillis: Math.max(10_000, Number(process.env.ILKKUN_PG_IDLE_TIMEOUT_MS || 30_000)),
    connectionTimeoutMillis: Math.max(2000, Number(process.env.ILKKUN_PG_CONNECT_TIMEOUT_MS || 10_000)),
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  };
}

function attachPoolResilience(pool) {
  const rawQuery = pool.query.bind(pool);
  pool.query = async function queryWithRetry(text, params, config) {
    try {
      return await rawQuery(text, params, config);
    } catch (e) {
      if (!isPgTransientConnectionError(e)) throw e;
      console.warn('[pg] transient query error, retrying with fresh pool', e?.message || e);
      await resetRemoteConfigPool();
      const next = getRemoteConfigPool();
      if (!next) throw e;
      return pg.Pool.prototype.query.call(next, text, params, config);
    }
  };
  pool.on('error', (err) => {
    console.error('[pg] idle client error — resetting pool', err?.message || err);
    void resetRemoteConfigPool();
  });
  return pool;
}

/** PostgreSQL 풀 종료 + jobs 저장소 모드 캐시 초기화 (graceful shutdown·idle client error) */
export async function resetRemoteConfigPool() {
  if (poolResetInFlight) return poolResetInFlight;
  poolResetInFlight = (async () => {
    const old = remoteConfigPgPool;
    remoteConfigPgPool = null;
    clearJobsStorageModeCache();
    if (!old) return;
    try {
      await old.end();
    } catch (e) {
      console.warn('[pg] pool.end failed', e?.message || e);
    }
  })();
  try {
    await poolResetInFlight;
  } finally {
    poolResetInFlight = null;
  }
}

export function getRemoteConfigPool() {
  if (!isRemoteConfigPostgres()) return null;
  if (!remoteConfigPgPool) {
    const connectionString = String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
    remoteConfigPgPool = attachPoolResilience(new pg.Pool(buildPgPoolOptions(connectionString)));
  }
  return remoteConfigPgPool;
}

/** 헬스체크·관제용 — SELECT 1 */
export async function pingRemoteConfigPool() {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, reason: 'no_pool' };
  try {
    await pool.query('SELECT 1 AS ok');
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e?.message || String(e) };
  }
}

/** `ILKKUN_DATABASE_URL` 또는 `DATABASE_URL` 이 있으면 원격 설정은 PostgreSQL만 사용 (파일 샤드 비사용). */
export function isRemoteConfigPostgres() {
  return !!String(process.env.ILKKUN_DATABASE_URL || process.env.DATABASE_URL || '').trim();
}

export function assertDbOnlyMode(scope) {
  if (!isRemoteConfigPostgres()) {
    throw new Error(`[db-only] ${scope}: ILKKUN_DATABASE_URL 또는 DATABASE_URL 이 필요합니다.`);
  }
}

export function parseDocIdForRemoteDb(docId) {
  // Client doc ids use colons (`admin.sidebar.item:real_estate_info`) — DB doc_key is dot form.
  const parts = String(docId || '')
    .trim()
    .replace(/:/g, '.')
    .split('.')
    .filter(Boolean);
  if (parts.length < 2) return null;
  const realm = parts[0].toLowerCase();
  if (realm !== 'admin' && realm !== 'mobile') return null;
  const titleKey = parts[1];
  const docKey = parts.length > 2 ? parts.slice(2).join('.') : 'main';
  const tk = /^[a-z][a-z0-9_-]{0,100}$/;
  const dk = /^[a-z0-9][a-z0-9_.-]{0,120}$/;
  if (!tk.test(titleKey) || !dk.test(docKey)) return null;
  return { realm, titleKey, docKey };
}

export function buildDocIdFromDbParts(realm, titleKey, docKey) {
  if (!docKey || docKey === 'main') return `${realm}.${titleKey}`;
  const dotted = `${realm}.${titleKey}.${docKey}`;
  return dotted.replace(/\.(item|group)\.([a-z0-9][a-z0-9_-]*)$/i, '.$1:$2');
}

export async function tableExists(pool, tableName) {
  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS ok`,
    [tableName],
  );
  return !!rows[0]?.ok;
}

export async function viewExists(pool, viewName) {
  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.views
       WHERE table_schema = 'public' AND table_name = $1
     ) AS ok`,
    [viewName],
  );
  return !!rows[0]?.ok;
}

let mobileJobsIsolationMode = null;
let mobileJobsByMenuMode = null;
let mobileJobsLegacyTableMode = null;

export async function useMobileJobsIsolationStorage(deps) {
  const { getRemoteConfigPool } = deps;
  if (mobileJobsIsolationMode != null) return mobileJobsIsolationMode;
  const pool = getRemoteConfigPool();
  if (!pool) {
    mobileJobsIsolationMode = false;
    return false;
  }
  try {
    const hasView = await viewExists(pool, 'mobile_jobs_unified_v');
    if (hasView) {
      mobileJobsIsolationMode = true;
      return true;
    }
    mobileJobsIsolationMode =
      (await tableExists(pool, 'mobile_jobs_guin')) ||
      (await tableExists(pool, 'mobile_jobs_recruit'));
    return mobileJobsIsolationMode;
  } catch (e) {
    if (isPgTransientConnectionError(e)) throw e;
    mobileJobsIsolationMode = false;
    return false;
  }
}

export async function useMobileJobsByMenuStorage(deps) {
  const { getRemoteConfigPool } = deps;
  if (mobileJobsByMenuMode != null) return mobileJobsByMenuMode;
  const pool = getRemoteConfigPool();
  if (!pool) {
    mobileJobsByMenuMode = false;
    return false;
  }
  try {
    mobileJobsByMenuMode = await tableExists(pool, 'mobile_jobs_by_menu');
    return mobileJobsByMenuMode;
  } catch (e) {
    if (isPgTransientConnectionError(e)) throw e;
    mobileJobsByMenuMode = false;
    return false;
  }
}

export async function useLegacyJobsTableStorage(deps) {
  const { getRemoteConfigPool } = deps;
  if (mobileJobsLegacyTableMode != null) return mobileJobsLegacyTableMode;
  const pool = getRemoteConfigPool();
  if (!pool) {
    mobileJobsLegacyTableMode = false;
    return false;
  }
  try {
    mobileJobsLegacyTableMode = await tableExists(pool, 'jobs');
    return mobileJobsLegacyTableMode;
  } catch (e) {
    if (isPgTransientConnectionError(e)) throw e;
    mobileJobsLegacyTableMode = false;
    return false;
  }
}

/** isolation·byMenu·legacyJobs — jobsDbOps 와 동일 (isolation 시 byMenu/legacyJobs 끔) */
export async function resolveJobsStorageFlags(deps) {
  const isolation = await useMobileJobsIsolationStorage(deps);
  const byMenu = isolation ? false : await useMobileJobsByMenuStorage(deps);
  const legacyJobs = isolation || byMenu ? false : await useLegacyJobsTableStorage(deps);
  return { isolation, byMenu, legacyJobs };
}

/** jobs 읽기 쿼리가 장시간 잠금·풀 스캔으로 붙지 않도록 서버 측 statement_timeout (ms). ILKKUN_PG_STATEMENT_TIMEOUT_MS 로 조절. */
export function buildPoolConnectionString(raw) {
  const base = String(raw || '').trim();
  if (!base) return base;
  if (/statement_timeout/i.test(base)) return base;
  const ms = Math.max(1000, Math.min(Number(process.env.ILKKUN_PG_STATEMENT_TIMEOUT_MS || 25000), 120000));
  const opt = `-c statement_timeout=${ms}`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}options=${encodeURIComponent(opt)}`;
}

export function jobFromPgRow(row, opts = {}) {
  let b = row?.body;
  if (b && typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  const j = b && typeof b === 'object' ? { ...b } : null;
  if (!j) return null;
  const pgId = row?.id != null ? String(row.id).trim() : '';
  if (pgId) j.id = pgId;
  /** 024 정규화 컬럼 — body 좌표·상태가 비면 컬럼으로 보강 */
  if (row && typeof row === 'object') {
    const overlayNum = (key, col) => {
      const n = Number(col);
      if (!Number.isFinite(n)) return;
      const raw = j[key];
      /** null/'' → Number 시 0 이 되어 finite 로 오인 → dep_lat 오버레이 누락·지도 핀 실종 */
      if (raw === undefined || raw === null || raw === '') {
        j[key] = n;
        return;
      }
      const cur = Number(raw);
      if (!Number.isFinite(cur) || cur === 0) j[key] = n;
    };
    overlayNum('errandDepartureLat', row.dep_lat);
    overlayNum('errandDepartureLng', row.dep_lng);
    overlayNum('errandDestinationLat', row.dest_lat);
    overlayNum('errandDestinationLng', row.dest_lng);
    if (!String(j.status || '').trim() && row.status_enum != null) {
      j.status = String(row.status_enum);
    }
    if (!String(j.errandStatus || '').trim() && row.errand_status != null) {
      j.errandStatus = String(row.errand_status);
    }
    if (!(Number(j.errandListingDeadlineAt) > 0) && row.listing_deadline_at) {
      const t = new Date(row.listing_deadline_at).getTime();
      if (Number.isFinite(t) && t > 0) j.errandListingDeadlineAt = t;
    }
    /** 025 MH 정규화 컬럼 */
    if (!String(j.matchOriginId || '').trim() && row.origin_id != null) {
      j.matchOriginId = String(row.origin_id);
    }
    if (!String(j.matchRequesterLoginId || '').trim() && row.requester_login_id != null) {
      j.matchRequesterLoginId = String(row.requester_login_id);
    }
    if (!String(j.authorLoginId || '').trim() && row.poster_login_id != null) {
      j.authorLoginId = String(row.poster_login_id);
    }
    if (j.hideFromMatchList == null && row.hide_from_match_list != null) {
      j.hideFromMatchList = row.hide_from_match_list === true;
    }
    /** 027 구인 정규화 컬럼 */
    if (!String(j.authorLoginId || '').trim() && row.author_login_id != null) {
      j.authorLoginId = String(row.author_login_id);
    }
    if (j.isDeleted == null && row.is_deleted != null) {
      j.isDeleted = row.is_deleted === true;
    }
    if (!String(j.recruitWorkZonecode || '').trim() && row.region_code != null) {
      j.recruitWorkZonecode = String(row.region_code);
    }
    if (!String(j.category || '').trim() && row.job_type != null) {
      j.category = String(row.job_type);
    }
    overlayNum('latitude', row.lat);
    overlayNum('longitude', row.lng);
    if (!String(j.adEndDate || '').trim() && row.listing_deadline_at) {
      const d = new Date(row.listing_deadline_at);
      if (!Number.isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        j.adEndDate = `${y}-${m}-${day}`;
      }
    }
  }
  const includeDeleted = opts.includeDeleted === true;
  if (
    !includeDeleted &&
    (j.isDeleted === true || String(j.isDeleted || '').toLowerCase() === 'true')
  ) {
    return null;
  }
  return j;
}

export { jobsMenuDbTable as menuTableName } from './menuRegistry.mjs';
