import { getRemoteConfigPool } from '../dbUtils.mjs';
import { ERRAND_DRIVER_LOCATION_MAX_AGE_MS, ERRAND_DISPATCH_STAGE1_LIMIT } from './errandDispatchConstants.mjs';

export { errandDispatchSchemaReady as errandDispatchTablesReady } from './errandDispatchDb.mjs';
export { errandDispatchSchemaReady } from './errandDispatchDb.mjs';

/**
 * @param {{
 *   driverLoginId: string,
 *   lat: number,
 *   lng: number,
 *   isOnline?: boolean,
 *   headingDeg?: number | null,
 *   speedMps?: number | null,
 *   accuracyM?: number | null,
 *   deviceId?: string | null,
 *   appVersion?: string | null,
 * }} input
 */
export async function upsertDriverLocation(input) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[driver/location] PostgreSQL pool 없음');

  const driverLoginId = String(input.driverLoginId || '').trim().toLowerCase();
  if (!driverLoginId) throw new Error('driverLoginId required');

  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('lat/lng required');
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new Error('lat/lng out of range');

  const isOnline = input.isOnline !== false;
  const headingDeg = input.headingDeg != null && Number.isFinite(Number(input.headingDeg)) ? Number(input.headingDeg) : null;
  const speedMps = input.speedMps != null && Number.isFinite(Number(input.speedMps)) ? Number(input.speedMps) : null;
  const accuracyM = input.accuracyM != null && Number.isFinite(Number(input.accuracyM)) ? Number(input.accuracyM) : null;
  const deviceId = input.deviceId != null ? String(input.deviceId).slice(0, 128) : null;
  const appVersion = input.appVersion != null ? String(input.appVersion).slice(0, 64) : null;

  const { rows } = await pool.query(
    `INSERT INTO errand_driver_locations
       (driver_login_id, lat, lng, geom, is_online, heading_deg, speed_mps, accuracy_m, device_id, app_version, updated_at)
     VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, $4, $5, $6, $7, $8, $9, now())
     ON CONFLICT (driver_login_id) DO UPDATE SET
       lat = EXCLUDED.lat,
       lng = EXCLUDED.lng,
       geom = EXCLUDED.geom,
       is_online = EXCLUDED.is_online,
       heading_deg = EXCLUDED.heading_deg,
       speed_mps = EXCLUDED.speed_mps,
       accuracy_m = EXCLUDED.accuracy_m,
       device_id = COALESCE(EXCLUDED.device_id, errand_driver_locations.device_id),
       app_version = COALESCE(EXCLUDED.app_version, errand_driver_locations.app_version),
       updated_at = now()
     RETURNING driver_login_id, lat, lng, is_online, updated_at`,
    [driverLoginId, lat, lng, isOnline, headingDeg, speedMps, accuracyM, deviceId, appVersion],
  );
  return rows[0];
}

/**
 * 1단계: 출발지 반경 내 온라인 기사 (PostGIS ST_DWithin)
 * @param {{ lat: number, lng: number, radiusM: number, excludeLoginIds?: string[], maxAgeMs?: number, limit?: number }} opts
 */
export async function findOnlineDriversNearPoint(opts) {
  const pool = getRemoteConfigPool();
  if (!pool) return [];

  const lat = Number(opts.lat);
  const lng = Number(opts.lng);
  const radiusM = Number(opts.radiusM);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusM)) return [];

  const maxAgeMs = Number(opts.maxAgeMs ?? ERRAND_DRIVER_LOCATION_MAX_AGE_MS);
  const limit = Math.min(Math.max(Number(opts.limit ?? ERRAND_DISPATCH_STAGE1_LIMIT) || 50, 1), 50);
  const exclude = Array.isArray(opts.excludeLoginIds)
    ? opts.excludeLoginIds.map((x) => String(x).trim().toLowerCase()).filter(Boolean)
    : [];

  const { rows } = await pool.query(
    `SELECT
       d.driver_login_id,
       d.lat,
       d.lng,
       d.heading_deg,
       d.speed_mps,
       d.updated_at,
       ST_Distance(
         d.geom,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
       ) AS distance_m
     FROM errand_driver_locations d
     WHERE d.is_online = true
       AND d.updated_at >= now() - ($4::bigint * interval '1 millisecond')
       AND ST_DWithin(
         d.geom,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
         $3
       )
       AND (cardinality($5::text[]) = 0 OR NOT (d.driver_login_id = ANY($5::text[])))
     ORDER BY distance_m ASC
     LIMIT $6`,
    [lat, lng, radiusM, maxAgeMs, exclude, limit],
  );
  return rows;
}

/**
 * 기사 본인 위치 행 — 자체 진단(왜 배차가 안 오는지)용.
 * @param {string} driverLoginId
 */
export async function readDriverLocationRow(driverLoginId) {
  const pool = getRemoteConfigPool();
  const id = String(driverLoginId || '').trim().toLowerCase();
  if (!pool || !id) return null;
  try {
    const { rows } = await pool.query(
      `SELECT driver_login_id, lat, lng, is_online, updated_at,
              (EXTRACT(EPOCH FROM (now() - updated_at)) * 1000)::bigint AS age_ms
         FROM errand_driver_locations
        WHERE driver_login_id = $1
        LIMIT 1`,
      [id],
    );
    return rows[0] || null;
  } catch (e) {
    console.warn('[errand-driver-location] read row failed', e?.message || e);
    return null;
  }
}

/** MAX_AGE 이내 온라인 기사 수 — 배차 0건 진단용 */
export async function countFreshOnlineDrivers(maxAgeMs = ERRAND_DRIVER_LOCATION_MAX_AGE_MS) {
  const pool = getRemoteConfigPool();
  if (!pool) return 0;
  const age = Number(maxAgeMs);
  if (!Number.isFinite(age) || age <= 0) return 0;
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n
       FROM errand_driver_locations
       WHERE is_online = true
         AND updated_at >= now() - ($1::bigint * interval '1 millisecond')`,
      [age],
    );
    return Number(rows[0]?.n) || 0;
  } catch {
    return 0;
  }
}

/**
 * 운행 중 기사 목록 (2·3단계)
 */
export async function listInProgressActiveTrips() {
  const pool = getRemoteConfigPool();
  if (!pool) return [];
  const { rows } = await pool.query(
    `SELECT
       t.id,
       t.driver_login_id,
       t.errand_listing_id,
       t.dest_lat,
       t.dest_lng,
       t.route_geom,
       l.lat AS current_lat,
       l.lng AS current_lng,
       l.geom AS current_geom
     FROM errand_driver_active_trips t
     LEFT JOIN errand_driver_locations l ON l.driver_login_id = t.driver_login_id
     WHERE t.status = 'in_progress'
     ORDER BY t.started_at DESC
     LIMIT 200`,
  );
  return rows;
}

/**
 * @param {string} driverLoginId
 * @param {{ errandListingId: string, destLat: number, destLng: number, routeWkt?: string | null }} trip
 */
export async function upsertActiveTrip(driverLoginId, trip) {
  const pool = getRemoteConfigPool();
  if (!pool) throw new Error('[active-trip] PostgreSQL pool 없음');
  const id = String(driverLoginId || '').trim().toLowerCase();
  const listingId = String(trip.errandListingId || '').trim();
  const destLat = Number(trip.destLat);
  const destLng = Number(trip.destLng);
  if (!id || !listingId || !Number.isFinite(destLat) || !Number.isFinite(destLng)) {
    throw new Error('active trip fields required');
  }
  const routeWkt = trip.routeWkt ? String(trip.routeWkt) : null;
  const { rows } = await pool.query(
    `INSERT INTO errand_driver_active_trips
       (driver_login_id, errand_listing_id, dest_lat, dest_lng, dest_geom, route_geom, route_updated_at, status)
     VALUES (
       $1, $2, $3, $4,
       ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography,
       CASE WHEN $5::text IS NOT NULL AND length($5::text) > 0
            THEN ST_GeogFromText($5::text)
            ELSE NULL END,
       CASE WHEN $5::text IS NOT NULL AND length($5::text) > 0 THEN now() ELSE NULL END,
       'in_progress'
     )
     ON CONFLICT (driver_login_id, errand_listing_id) DO UPDATE SET
       dest_lat = EXCLUDED.dest_lat,
       dest_lng = EXCLUDED.dest_lng,
       dest_geom = EXCLUDED.dest_geom,
       route_geom = COALESCE(EXCLUDED.route_geom, errand_driver_active_trips.route_geom),
       route_updated_at = COALESCE(EXCLUDED.route_updated_at, errand_driver_active_trips.route_updated_at),
       status = 'in_progress'
     RETURNING id, driver_login_id, errand_listing_id`,
    [id, listingId, destLat, destLng, routeWkt],
  );
  return rows[0];
}

/**
 * 진행 중 운행 1건 + 현재 위치↔동선 거리.
 * @param {string} driverLoginId
 * @param {number} lat
 * @param {number} lng
 */
export async function readInProgressTripOffRoute(driverLoginId, lat, lng) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const id = String(driverLoginId || '').trim().toLowerCase();
  const la = Number(lat);
  const ln = Number(lng);
  if (!id || !Number.isFinite(la) || !Number.isFinite(ln)) return null;
  const { rows } = await pool.query(
    `SELECT
       t.id,
       t.driver_login_id,
       t.errand_listing_id,
       t.dest_lat,
       t.dest_lng,
       CASE
         WHEN t.route_geom IS NULL THEN NULL
         ELSE ST_Distance(
           t.route_geom,
           ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography
         )
       END AS distance_m
     FROM errand_driver_active_trips t
     WHERE t.driver_login_id = $1 AND t.status = 'in_progress'
     ORDER BY t.started_at DESC
     LIMIT 1`,
    [id, la, ln],
  );
  return rows[0] || null;
}

/**
 * 이탈 후 새 자동차 동선으로 route_geom 교체 (COALESCE 아님).
 * @param {string} driverLoginId
 * @param {string} listingId
 * @param {string} routeWkt
 */
export async function replaceActiveTripRouteGeom(driverLoginId, listingId, routeWkt) {
  const pool = getRemoteConfigPool();
  if (!pool) return null;
  const id = String(driverLoginId || '').trim().toLowerCase();
  const lid = String(listingId || '').trim();
  const wkt = String(routeWkt || '').trim();
  if (!id || !lid || !wkt) return null;
  const { rows } = await pool.query(
    `UPDATE errand_driver_active_trips
     SET route_geom = ST_GeogFromText($3::text),
         route_updated_at = now()
     WHERE driver_login_id = $1
       AND errand_listing_id = $2
       AND status = 'in_progress'
     RETURNING id, errand_listing_id`,
    [id, lid, wkt],
  );
  return rows[0] || null;
}
