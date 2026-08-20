/**
 * 1단계: PostGIS ST_DWithin — 출발지 5km · 온라인 기사 최대 50명
 */

import { findOnlineDriversNearPoint } from './errandDriverLocationDb.mjs';
import {
  ERRAND_DISPATCH_RADIUS_DEP_M,
  ERRAND_DISPATCH_CANDIDATE_SOURCE,
  ERRAND_DISPATCH_STAGE1_LIMIT,
} from './errandDispatchConstants.mjs';

/**
 * @param {{ dep: { lat: number, lng: number }, excludeLoginIds?: string[], radiusM?: number }} input
 * @returns {Promise<Array<{ driverLoginId: string, stage: 1, source: string, distanceM: number, score: number, meta: object }>>}
 */
export async function runDispatchStage1NearbyOnline(input) {
  const radiusM =
    Number.isFinite(Number(input.radiusM)) && Number(input.radiusM) > 0
      ? Number(input.radiusM)
      : ERRAND_DISPATCH_RADIUS_DEP_M;
  const rows = await findOnlineDriversNearPoint({
    lat: input.dep.lat,
    lng: input.dep.lng,
    radiusM,
    excludeLoginIds: input.excludeLoginIds,
    limit: ERRAND_DISPATCH_STAGE1_LIMIT,
  });

  return rows.map((row) => {
    const distanceM = Number(row.distance_m);
    return {
      driverLoginId: String(row.driver_login_id).toLowerCase(),
      stage: 1,
      source: ERRAND_DISPATCH_CANDIDATE_SOURCE.NEARBY_ONLINE,
      distanceM,
      score: 1000 - Math.min(distanceM, 999),
      meta: { updatedAt: row.updated_at },
    };
  });
}
