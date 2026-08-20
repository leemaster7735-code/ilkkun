/**
 * 3단계: 목적지 5km 연계 — (A) 운행 목적지↔신규 출발지 (B) 신규 건 목적지 주변 연계 listing 탐색
 */

import { getRemoteConfigPool } from '../dbUtils.mjs';
import { listInProgressActiveTrips } from './errandDriverLocationDb.mjs';
import {
  ERRAND_DISPATCH_RADIUS_DEST_M,
  ERRAND_DISPATCH_CANDIDATE_SOURCE,
} from './errandDispatchConstants.mjs';

/**
 * @param {{
 *   listingId: string,
 *   dep: { lat: number, lng: number },
 *   dest: { lat: number, lng: number } | null,
 *   excludeLoginIds?: string[],
 *   existingDriverIds?: Set<string>,
 * }} input
 */
export async function runDispatchStage3DestinationLink(input) {
  const pool = getRemoteConfigPool();
  if (!pool) return [];

  const exclude = new Set(input.excludeLoginIds || []);
  const seen = new Set(input.existingDriverIds || []);
  const out = [];
  const activeTrips = await listInProgressActiveTrips();

  /** 3-A: 운행 중 기사 목적지 ↔ 이번 심부름 출발지 5km 이내 → 연계 후보 */
  for (const trip of activeTrips) {
    const driverId = String(trip.driver_login_id || '').toLowerCase();
    if (!driverId || exclude.has(driverId) || seen.has(driverId)) continue;

    const { rows } = await pool.query(
      `SELECT ST_DWithin(
         t.dest_geom,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
         $3
       ) AS within,
       ST_Distance(
         t.dest_geom,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
       ) AS distance_m
       FROM errand_driver_active_trips t
       WHERE t.id = $4 AND t.status = 'in_progress'`,
      [input.dep.lat, input.dep.lng, ERRAND_DISPATCH_RADIUS_DEST_M, trip.id],
    );
    if (rows[0]?.within !== true) continue;

    const distanceM = Number(rows[0]?.distance_m) || 0;
    seen.add(driverId);
    out.push({
      driverLoginId: driverId,
      stage: 3,
      source: ERRAND_DISPATCH_CANDIDATE_SOURCE.DESTINATION_LINK,
      distanceM,
      score: 600 - Math.min(distanceM, 599),
      meta: { linkType: 'trip_dest_near_new_dep', linkedTripListingId: trip.errand_listing_id },
    });
  }

  /** 3-B: 이번 심부름 목적지 5km 내 다른 대기 심부름 건 탐색 → 해당 출발지 근처 온라인 기사 연계 */
  if (input.dest) {
    const { rows: linkedListings } = await pool.query(
      `SELECT id,
              (body->>'errandDepartureLat')::double precision AS dep_lat,
              (body->>'errandDepartureLng')::double precision AS dep_lng
       FROM mobile_jobs_errand
       WHERE id <> $1
         AND (body->>'errandDepartureLat') ~ '^-?[0-9]'
         AND (body->>'errandDepartureLng') ~ '^-?[0-9]'
         AND ST_DWithin(
           ST_SetSRID(ST_MakePoint(
             (body->>'errandDepartureLng')::double precision,
             (body->>'errandDepartureLat')::double precision
           ), 4326)::geography,
           ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography,
           $4
         )
       ORDER BY updated_at DESC
       LIMIT 20`,
      [input.listingId, input.dest.lat, input.dest.lng, ERRAND_DISPATCH_RADIUS_DEST_M],
    );

    for (const linked of linkedListings) {
      const linkedDepLat = Number(linked.dep_lat);
      const linkedDepLng = Number(linked.dep_lng);
      if (!Number.isFinite(linkedDepLat) || !Number.isFinite(linkedDepLng)) continue;

      const { rows: drivers } = await pool.query(
        `SELECT d.driver_login_id,
                ST_Distance(
                  d.geom,
                  ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
                ) AS distance_m
         FROM errand_driver_locations d
         WHERE d.is_online = true
           AND ST_DWithin(
             d.geom,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
             $3
           )
         ORDER BY distance_m ASC
         LIMIT 10`,
        [linkedDepLat, linkedDepLng, ERRAND_DISPATCH_RADIUS_DEST_M],
      );

      for (const d of drivers) {
        const driverId = String(d.driver_login_id).toLowerCase();
        if (exclude.has(driverId) || seen.has(driverId)) continue;
        seen.add(driverId);
        const distanceM = Number(d.distance_m) || 0;
        out.push({
          driverLoginId: driverId,
          stage: 3,
          source: ERRAND_DISPATCH_CANDIDATE_SOURCE.DESTINATION_LINK,
          distanceM,
          score: 550 - Math.min(distanceM, 549),
          meta: {
            linkType: 'near_linked_listing_dep',
            linkedListingId: linked.id,
            anchorListingId: input.listingId,
          },
        });
      }
    }
  }

  return out;
}
