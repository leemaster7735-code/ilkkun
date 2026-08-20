import { getRemoteConfigPool } from '../dbUtils.mjs';
import {
  driverHasActiveOffer,
  errandDispatchOffersReady,
  markOffersAcceptedForListing,
} from './errandDispatchOfferDb.mjs';
import { errandJobsGeoColumnsReady } from './errandJobsGeoColumns.mjs';

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandDispatchSchemaReady(pool = getRemoteConfigPool()) {
  if (!pool) return false;
  try {
    const { rows } = await pool.query(
      `SELECT
         EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS postgis,
         EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'public' AND table_name = 'errand_driver_locations'
         ) AS loc,
         EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'public' AND table_name = 'errand_dispatch_runs'
         ) AS runs,
         EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'public' AND table_name = 'errand_dispatch_candidates'
         ) AS candidates`,
    );
    return (
      rows[0]?.postgis === true &&
      rows[0]?.loc === true &&
      rows[0]?.runs === true &&
      rows[0]?.candidates === true
    );
  } catch {
    return false;
  }
}

/**
 * @param {import('pg').Pool | null | undefined} pool
 */
export async function errandDispatchAcceptancesReady(pool = getRemoteConfigPool()) {
  if (!pool) return false;
  try {
    const { rows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'errand_dispatch_acceptances'
       ) AS ready`,
    );
    return rows[0]?.ready === true;
  } catch {
    return false;
  }
}

/**
 * @param {import('pg').Pool} pool
 * @param {string} listingId
 * @param {string} errorMessage
 */
export async function markDispatchRunFailed(pool, listingId, errorMessage) {
  const msg = String(errorMessage || 'dispatch_failed').slice(0, 2000);
  await pool.query(
    `UPDATE errand_dispatch_runs
     SET status = 'failed', error_message = $2, completed_at = now()
     WHERE errand_listing_id = $1 AND status = 'running'`,
    [String(listingId || '').trim(), msg],
  );
}

/**
 * errand_dispatch_runs 행 잠금 + run_id 확보
 * @param {import('pg').PoolClient} client
 */
export async function lockOrCreateDispatchRun(client, { listingId, dep, dest }) {
  const { rows: existing } = await client.query(
    `SELECT id, status, started_at FROM errand_dispatch_runs
     WHERE errand_listing_id = $1
     FOR UPDATE`,
    [listingId],
  );

  /** running 고착(프로세스 크래시 등) — 25초 지나면 재배차 허용 (기사 ON 후 즉시 재시도) */
  const STALE_RUNNING_MS = 25_000;

  if (existing.length > 0) {
    const row = existing[0];
    if (row.status === 'running') {
      const startedAt = row.started_at ? new Date(row.started_at).getTime() : 0;
      const ageMs = Number.isFinite(startedAt) ? Date.now() - startedAt : STALE_RUNNING_MS + 1;
      if (ageMs < STALE_RUNNING_MS) {
        return { blocked: true, reason: 'dispatch_already_running', runId: row.id };
      }
      await client.query(
        `UPDATE errand_dispatch_runs
         SET status = 'failed', error_message = 'stale_running_reclaimed', completed_at = now()
         WHERE id = $1 AND status = 'running'`,
        [row.id],
      );
    }
    await client.query(
      `UPDATE errand_dispatch_runs
       SET status = 'running', started_at = now(), error_message = NULL, completed_at = NULL,
           dep_lat = $2, dep_lng = $3,
           dep_geom = ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography,
           dest_lat = $4::double precision, dest_lng = $5::double precision,
           dest_geom = CASE WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326)::geography ELSE NULL END
       WHERE id = $1`,
      [row.id, dep.lat, dep.lng, dest?.lat ?? null, dest?.lng ?? null],
    );
    await client.query(`DELETE FROM errand_dispatch_candidates WHERE run_id = $1`, [row.id]);
    return { blocked: false, runId: row.id };
  }

  const ins = await client.query(
    `INSERT INTO errand_dispatch_runs
       (errand_listing_id, status, dep_lat, dep_lng, dep_geom, dest_lat, dest_lng, dest_geom, started_at)
     VALUES (
       $1, 'running',
       $2, $3, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography,
       $4::double precision, $5::double precision,
       CASE WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL
         THEN ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326)::geography ELSE NULL END,
       now()
     )
     RETURNING id`,
    [listingId, dep.lat, dep.lng, dest?.lat ?? null, dest?.lng ?? null],
  );
  return { blocked: false, runId: ins.rows[0].id };
}

/**
 * @param {import('pg').PoolClient} client
 * @param {number} runId
 * @param {Array<{ driverLoginId: string, stage: number, source: string, distanceM: number|null, score: number, meta?: object }>} candidates
 */
export async function persistDispatchCandidates(client, runId, candidates) {
  for (const c of candidates) {
    await client.query(
      `INSERT INTO errand_dispatch_candidates
         (run_id, driver_login_id, stage, source, distance_m, score, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (run_id, driver_login_id, stage, source) DO UPDATE SET
         distance_m = EXCLUDED.distance_m,
         score = EXCLUDED.score,
         meta = EXCLUDED.meta`,
      [
        runId,
        c.driverLoginId,
        c.stage,
        c.source,
        c.distanceM,
        c.score,
        JSON.stringify(c.meta || {}),
      ],
    );
  }
  await client.query(
    `UPDATE errand_dispatch_runs
     SET status = 'completed', candidate_count = $2, completed_at = now()
     WHERE id = $1`,
    [runId, candidates.length],
  );
}

/**
 * @param {string} listingId
 */
export async function fetchDispatchSnapshot(listingId) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const id = String(listingId || '').trim();
  if (!id) return null;

  const acceptancesReady = await errandDispatchAcceptancesReady(pool);
  const { rows: runs } = await pool.query(
    acceptancesReady
      ? `SELECT r.*,
                a.driver_login_id AS accepted_driver_login_id,
                a.accepted_at
         FROM errand_dispatch_runs r
         LEFT JOIN errand_dispatch_acceptances a
           ON a.errand_listing_id = r.errand_listing_id AND a.status = 'accepted'
         WHERE r.errand_listing_id = $1
         ORDER BY r.id DESC
         LIMIT 1`
      : `SELECT r.*,
                NULL::text AS accepted_driver_login_id,
                NULL::timestamptz AS accepted_at
         FROM errand_dispatch_runs r
         WHERE r.errand_listing_id = $1
         ORDER BY r.id DESC
         LIMIT 1`,
    [id],
  );
  if (!runs.length) return null;

  const run = runs[0];
  const { rows: candidates } = await pool.query(
    `SELECT driver_login_id, stage, source, distance_m, score, meta, created_at
     FROM errand_dispatch_candidates
     WHERE run_id = $1
     ORDER BY score DESC, distance_m ASC NULLS LAST`,
    [run.id],
  );
  return { run, candidates };
}

/**
 * 기사 위치 기준 stage1 반경 내 미매칭 심부름 원글 (늦은 기사 재배차용).
 * @param {{ lat: number, lng: number, radiusM: number, limit?: number }} opts
 * @param {import('pg').Pool | null | undefined} pool
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
export async function listNearbyUnmatchedErrandOrigins(
  opts,
  pool = getRemoteConfigPool(),
) {
  if (!pool) return [];
  const lat = Number(opts.lat);
  const lng = Number(opts.lng);
  const radiusM = Number(opts.radiusM);
  const limit = Math.min(Math.max(Number(opts.limit) || 5, 1), 20);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusM)) return [];

  try {
    const acceptancesReady = await errandDispatchAcceptancesReady(pool);
    const useGeom = await errandJobsGeoColumnsReady(pool);

    /** 024+ : dep_geom 우선, NULL 이면 body lat/lng 폴백(구 데이터·이중쓰기 누락 대비) */
    const geoPred = useGeom
      ? `((
             e.dep_geom IS NOT NULL
             AND ST_DWithin(
               e.dep_geom,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
               $3
             )
           ) OR (
             e.dep_geom IS NULL
             AND (e.body->>'errandDepartureLat') ~ '^-?[0-9]'
             AND (e.body->>'errandDepartureLng') ~ '^-?[0-9]'
             AND ST_DWithin(
               ST_SetSRID(ST_MakePoint(
                 (e.body->>'errandDepartureLng')::double precision,
                 (e.body->>'errandDepartureLat')::double precision
               ), 4326)::geography,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
               $3
             )
           ))`
      : `(e.body->>'errandDepartureLat') ~ '^-?[0-9]'
             AND (e.body->>'errandDepartureLng') ~ '^-?[0-9]'
             AND ST_DWithin(
               ST_SetSRID(ST_MakePoint(
                 (e.body->>'errandDepartureLng')::double precision,
                 (e.body->>'errandDepartureLat')::double precision
               ), 4326)::geography,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
               $3
             )`;

    const orderDist = useGeom
      ? `ST_Distance(
             COALESCE(
               e.dep_geom,
               ST_SetSRID(ST_MakePoint(
                 NULLIF(e.body->>'errandDepartureLng','')::double precision,
                 NULLIF(e.body->>'errandDepartureLat','')::double precision
               ), 4326)::geography
             ),
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
           ) ASC`
      : `ST_Distance(
             ST_SetSRID(ST_MakePoint(
               (e.body->>'errandDepartureLng')::double precision,
               (e.body->>'errandDepartureLat')::double precision
             ), 4326)::geography,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
           ) ASC`;

    const statusPred = useGeom
      ? `COALESCE(e.status_enum, e.body->>'status', '') NOT IN ('매칭완료', '매칭확정', '미체결')
             AND COALESCE(e.errand_status, e.body->>'errandStatus', '') NOT IN ('matched', 'completed', 'unfilled')`
      : `COALESCE(e.body->>'status', '') NOT IN ('매칭완료', '매칭확정', '미체결')
             AND COALESCE(e.body->>'errandStatus', '') NOT IN ('matched', 'completed', 'unfilled')`;

    const selectCols = useGeom
      ? `e.id, e.body, e.dep_lat, e.dep_lng, e.dest_lat, e.dest_lng`
      : `e.id, e.body`;

    const { rows } = await pool.query(
      acceptancesReady
        ? `SELECT ${selectCols}
           FROM mobile_jobs_errand e
           LEFT JOIN errand_dispatch_acceptances a
             ON a.errand_listing_id = e.id AND a.status = 'accepted'
           WHERE a.id IS NULL
             AND COALESCE(e.body->>'isMatchHistory', 'false') <> 'true'
             AND COALESCE(e.body->>'isDeleted', 'false') <> 'true'
             AND ${statusPred}
             AND ${geoPred}
           ORDER BY ${orderDist},
           e.updated_at ASC
           LIMIT $4`
        : `SELECT ${selectCols}
           FROM mobile_jobs_errand e
           WHERE COALESCE(e.body->>'isMatchHistory', 'false') <> 'true'
             AND COALESCE(e.body->>'isDeleted', 'false') <> 'true'
             AND ${statusPred}
             AND ${geoPred}
           ORDER BY ${orderDist},
           e.updated_at ASC
           LIMIT $4`,
      [lat, lng, radiusM, limit],
    );
    return rows.map((row) => {
      let body = {};
      try {
        body =
          row.body && typeof row.body === 'object'
            ? row.body
            : typeof row.body === 'string'
              ? JSON.parse(row.body)
              : {};
      } catch {
        body = {};
      }
      const merged = { ...body, id: String(row.id || body.id || '').trim() };
      /** 정규화 컬럼 → 엔진 parseErrandListingGeo 폴백 */
      if (row.dep_lat != null && merged.errandDepartureLat == null) {
        merged.errandDepartureLat = Number(row.dep_lat);
      }
      if (row.dep_lng != null && merged.errandDepartureLng == null) {
        merged.errandDepartureLng = Number(row.dep_lng);
      }
      if (row.dest_lat != null && merged.errandDestinationLat == null) {
        merged.errandDestinationLat = Number(row.dest_lat);
      }
      if (row.dest_lng != null && merged.errandDestinationLng == null) {
        merged.errandDestinationLng = Number(row.dest_lng);
      }
      if (row.dep_lat != null) merged.dep_lat = Number(row.dep_lat);
      if (row.dep_lng != null) merged.dep_lng = Number(row.dep_lng);
      return merged;
    });
  } catch (e) {
    console.warn(
      '[errandDispatchDb] listNearbyUnmatchedErrandOrigins failed',
      e instanceof Error ? e.message : e,
    );
    return [];
  }
}

/**
 * 기사 inbox — completed run 후보이며, 아직 수락 없거나 본인이 수락한 listingId 목록.
 * 스키마/풀 미준비면 [].
 * @param {string} driverLoginId
 * @param {import('pg').Pool | null | undefined} pool
 * @returns {Promise<string[]>}
 */
export async function listErrandDispatchInboxListingIds(
  driverLoginId,
  pool = getRemoteConfigPool(),
) {
  if (!pool) return [];
  const login = String(driverLoginId || '').trim().toLowerCase();
  if (!login) return [];
  try {
    if (!(await errandDispatchSchemaReady(pool))) return [];
    const acceptancesReady = await errandDispatchAcceptancesReady(pool);
    const { rows } = await pool.query(
      acceptancesReady
        ? `SELECT DISTINCT r.errand_listing_id AS listing_id
           FROM errand_dispatch_candidates c
           INNER JOIN errand_dispatch_runs r ON r.id = c.run_id
           LEFT JOIN errand_dispatch_acceptances a
             ON a.errand_listing_id = r.errand_listing_id AND a.status = 'accepted'
           WHERE LOWER(c.driver_login_id) = $1
             AND r.status = 'completed'
             AND (a.driver_login_id IS NULL OR LOWER(a.driver_login_id) = $1)
           ORDER BY listing_id`
        : `SELECT DISTINCT r.errand_listing_id AS listing_id
           FROM errand_dispatch_candidates c
           INNER JOIN errand_dispatch_runs r ON r.id = c.run_id
           WHERE LOWER(c.driver_login_id) = $1
             AND r.status = 'completed'
           ORDER BY listing_id`,
      [login],
    );
    return rows.map((r) => String(r.listing_id || '').trim()).filter(Boolean);
  } catch (e) {
    console.warn(
      '[errandDispatchDb] listErrandDispatchInboxListingIds failed',
      e instanceof Error ? e.message : e,
    );
    return [];
  }
}

/**
 * 낙관적 잠금 — listing당 accepted 1명
 * @param {{ listingId: string, driverLoginId: string, runId?: number }} input
 */
export async function acceptErrandDispatchOptimistic(input) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[dispatch/accept] PostgreSQL pool 없음');
  if (!(await errandDispatchAcceptancesReady(pool))) {
    return { ok: false, status: 503, message: '배차 수락 스키마(013)가 적용되지 않았습니다.' };
  }

  const listingId = String(input.listingId || '').trim();
  const driverLoginId = String(input.driverLoginId || '').trim().toLowerCase();
  if (!listingId || !driverLoginId) throw new Error('listingId and driverLoginId required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: runRows } = await client.query(
      `SELECT id, status FROM errand_dispatch_runs
       WHERE errand_listing_id = $1
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
      [listingId],
    );
    if (!runRows.length) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, message: '배차 run이 없습니다.' };
    }
    const run = runRows[0];
    if (run.status !== 'completed') {
      await client.query('ROLLBACK');
      return { ok: false, status: 409, message: '배차가 아직 완료되지 않았습니다.' };
    }

    const { rows: cand } = await client.query(
      `SELECT 1 FROM errand_dispatch_candidates
       WHERE run_id = $1 AND driver_login_id = $2
       LIMIT 1`,
      [run.id, driverLoginId],
    );
    if (!cand.length) {
      await client.query('ROLLBACK');
      return { ok: false, status: 403, message: '배차 후보군에 포함된 기사만 수락할 수 있습니다.' };
    }

    /** 023 적용 시 — 활성 offered 가 있는 기사만 수락 (배민식) */
    if (await errandDispatchOffersReady(pool)) {
      const hasOffer = await driverHasActiveOffer(client, listingId, driverLoginId);
      if (!hasOffer) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          status: 403,
          message: '유효한 AI 배차 제안이 있어야 수락할 수 있습니다.',
        };
      }
    }

    const ins = await client.query(
      `INSERT INTO errand_dispatch_acceptances
         (errand_listing_id, run_id, driver_login_id, status)
       SELECT $1, $2, $3, 'accepted'
       WHERE NOT EXISTS (
         SELECT 1 FROM errand_dispatch_acceptances
         WHERE errand_listing_id = $1 AND status = 'accepted'
       )
       RETURNING id, errand_listing_id, driver_login_id, accepted_at`,
      [listingId, run.id, driverLoginId],
    );

    if (!ins.rows.length) {
      const { rows: taken } = await client.query(
        `SELECT driver_login_id FROM errand_dispatch_acceptances
         WHERE errand_listing_id = $1 AND status = 'accepted'`,
        [listingId],
      );
      await client.query('ROLLBACK');
      return {
        ok: false,
        status: 409,
        message: '이미 다른 기사에게 배정되었습니다.',
        acceptedBy: taken[0]?.driver_login_id || null,
      };
    }

    if (await errandDispatchOffersReady(pool)) {
      try {
        await markOffersAcceptedForListing(client, listingId, driverLoginId);
      } catch (e) {
        console.warn(
          '[dispatch/accept] mark offers failed',
          e instanceof Error ? e.message : e,
        );
      }
    }

    await client.query('COMMIT');
    return { ok: true, acceptance: ins.rows[0], runId: run.id };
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
