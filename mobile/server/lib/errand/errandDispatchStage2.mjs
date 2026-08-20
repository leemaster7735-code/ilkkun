/**
 * 2단계: OSRM 동선 — 출발지 2km 이내 운행 중 기사
 */

import { listInProgressActiveTrips } from './errandDriverLocationDb.mjs';
import {
  ERRAND_DISPATCH_ROUTE_PROXIMITY_M,
  ERRAND_DISPATCH_CANDIDATE_SOURCE,
} from './errandDispatchConstants.mjs';
import {
  fetchOsrmDrivingRoute,
  latLngLineToGeographyWkt,
  isPointWithinMetersOfRoute,
} from './errandOsrmRoute.mjs';

/**
 * 이 단계는 배차 트랜잭션(BEGIN…COMMIT) 안에서 돌아가 커넥션·run 행 락을 잡고 있다.
 * 따라서 OSRM(외부 HTTP)은 **호출 수·총 소요 예산**을 넘기면 즉시 포기하고
 * 직선 근사로 판정한다 — 동시 배차가 몰려도 커넥션 풀이 마르지 않게 한다.
 */
const STAGE2_OSRM_MAX_CALLS = Math.max(
  0,
  parseInt(String(process.env.ILKKUN_DISPATCH_STAGE2_OSRM_MAX || '').trim(), 10) || 6,
);
const STAGE2_BUDGET_MS = Math.max(
  500,
  parseInt(String(process.env.ILKKUN_DISPATCH_STAGE2_BUDGET_MS || '').trim(), 10) || 2500,
);
const STAGE2_MAX_TRIPS = Math.max(
  10,
  parseInt(String(process.env.ILKKUN_DISPATCH_STAGE2_MAX_TRIPS || '').trim(), 10) || 120,
);

/**
 * @param {{
 *   dep: { lat: number, lng: number },
 *   excludeLoginIds?: string[],
 *   skipDriverIds?: Set<string>,
 *   client: import('pg').PoolClient,
 *   pool: import('pg').Pool,
 * }} input
 */
export async function runDispatchStage2RouteProximity(input) {
  const exclude = new Set(input.excludeLoginIds || []);
  const skip = input.skipDriverIds || new Set();
  const out = [];
  const allTrips = await listInProgressActiveTrips();
  /** 트랜잭션 내 왕복 쿼리 수 상한 — 운행 건이 폭증해도 락 시간이 선형으로 늘지 않게 */
  const activeTrips = allTrips.slice(0, STAGE2_MAX_TRIPS);
  if (allTrips.length > activeTrips.length) {
    console.warn('[ErrandDispatchStage2] active trips truncated', {
      total: allTrips.length,
      scanned: activeTrips.length,
    });
  }
  const startedAt = Date.now();
  let osrmCalls = 0;

  for (const trip of activeTrips) {
    const driverId = String(trip.driver_login_id || '').toLowerCase();
    if (!driverId || exclude.has(driverId) || skip.has(driverId)) continue;

    const curLat = Number(trip.current_lat ?? trip.dest_lat);
    const curLng = Number(trip.current_lng ?? trip.dest_lng);
    const destLat = Number(trip.dest_lat);
    const destLng = Number(trip.dest_lng);
    if (!Number.isFinite(curLat) || !Number.isFinite(curLng)) continue;

    let prox = { hit: false, distanceM: null };

    if (trip.route_geom) {
      const q = await input.client.query(
        `SELECT
           ST_DWithin($1::geography, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, $4) AS within,
           ST_Distance($1::geography, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) AS distance_m`,
        [trip.route_geom, input.dep.lat, input.dep.lng, ERRAND_DISPATCH_ROUTE_PROXIMITY_M],
      );
      prox = {
        hit: q.rows[0]?.within === true,
        distanceM: Number(q.rows[0]?.distance_m),
      };
    } else {
      const budgetLeft =
        osrmCalls < STAGE2_OSRM_MAX_CALLS && Date.now() - startedAt < STAGE2_BUDGET_MS;
      const route = budgetLeft
        ? await fetchOsrmDrivingRoute(curLat, curLng, destLat, destLng)
        : null;
      if (budgetLeft) osrmCalls += 1;
      const routeWkt = route
        ? latLngLineToGeographyWkt(route.coordinates)
        : latLngLineToGeographyWkt([
            [curLat, curLng],
            [destLat, destLng],
          ]);
      prox = await isPointWithinMetersOfRoute(
        input.pool,
        routeWkt,
        input.dep.lat,
        input.dep.lng,
        ERRAND_DISPATCH_ROUTE_PROXIMITY_M,
      );
      /** 직선 근사는 캐시하지 않는다 — route_geom 에 저장하면 이후 배차가 계속 직선으로 판정된다 */
      if (route && routeWkt && trip.id) {
        await input.client.query(
          `UPDATE errand_driver_active_trips
           SET route_geom = ST_GeogFromText($2::text), route_updated_at = now()
           WHERE id = $1`,
          [trip.id, routeWkt],
        );
      }
    }

    if (!prox.hit) continue;

    const distanceM = Number(prox.distanceM) || 0;
    out.push({
      driverLoginId: driverId,
      stage: 2,
      source: ERRAND_DISPATCH_CANDIDATE_SOURCE.ROUTE_PROXIMITY,
      distanceM,
      score: 800 - Math.min(distanceM, 799),
      meta: { activeErrandListingId: trip.errand_listing_id },
    });
  }

  return out;
}
