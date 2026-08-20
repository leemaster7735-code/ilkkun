/**
 * ErrandDispatchEngine — 심부름 AI 자동배차 오케스트레이터
 *
 * POST /api/errand 등록 후 비동기 호출.
 * 3단계를 순차 실행하고 errand_dispatch_runs 기준 SELECT FOR UPDATE 로 중복 배차 방지.
 * COMMIT 후 배민식 offer wave(SSE/FCM)를 시작한다.
 */

import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { isErrandOriginListingRow } from '../../../services/errand/errandMatchHistoryRules.mjs';
import {
  errandDispatchSchemaReady,
  lockOrCreateDispatchRun,
  persistDispatchCandidates,
  fetchDispatchSnapshot,
  markDispatchRunFailed,
} from './errandDispatchDb.mjs';
import { runDispatchStage1NearbyOnline } from './errandDispatchStage1.mjs';
import { findOnlineDriversNearPoint, countFreshOnlineDrivers } from './errandDriverLocationDb.mjs';
import { runDispatchStage2RouteProximity } from './errandDispatchStage2.mjs';
import { runDispatchStage3DestinationLink } from './errandDispatchStage3.mjs';
import { getErrandAiDispatchConfigResolved } from './errandAiDispatchConfigUtils.mjs';
import { startErrandDispatchOfferWaves } from './errandDispatchOfferWave.mjs';
import { ERRAND_DISPATCH_RADIUS_DEP_M } from './errandDispatchConstants.mjs';
import { supersedeOpenOffersForListing, errandDispatchOffersReady, fetchErrandListingJob } from './errandDispatchOfferDb.mjs';

export { acceptErrandDispatchOptimistic } from './errandDispatchDb.mjs';

/**
 * @param {unknown} job
 */
export function parseErrandListingGeo(job) {
  const j = job && typeof job === 'object' ? job : {};
  const listingId = String(j.id || '').trim();
  /** body JSON + 024 정규화 컬럼(dep_lat) 폴백 — 재배차·엔진 누락 방지 */
  const depLat = Number(
    j.errandDepartureLat ?? j.dep_lat ?? j.depLat ?? j.departureLat,
  );
  const depLng = Number(
    j.errandDepartureLng ?? j.dep_lng ?? j.depLng ?? j.departureLng,
  );
  const destLat = Number(
    j.errandDestinationLat ?? j.dest_lat ?? j.destLat ?? j.destinationLat,
  );
  const destLng = Number(
    j.errandDestinationLng ?? j.dest_lng ?? j.destLng ?? j.destinationLng,
  );
  const posterLoginId = String(j.authorLoginId || j.loginId || j.userId || j.authorUserId || '')
    .trim()
    .toLowerCase();
  const dep =
    Number.isFinite(depLat) &&
    Number.isFinite(depLng) &&
    !(depLat === 0 && depLng === 0)
      ? { lat: depLat, lng: depLng }
      : null;
  const dest =
    Number.isFinite(destLat) &&
    Number.isFinite(destLng) &&
    !(destLat === 0 && destLng === 0)
      ? { lat: destLat, lng: destLng }
      : null;
  return { dep, dest, listingId, posterLoginId };
}

/**
 * @param {Record<string, unknown>} job
 */
export function isErrandListingEligibleForDispatch(job) {
  if (!isErrandOriginListingRow(job)) return false;
  const st = String(job.status || '');
  if (st === '매칭완료' || st === '매칭확정') return false;
  const es = String(job.errandStatus || '');
  if (es === 'matched' || es === 'completed') return false;
  return true;
}

/**
 * @param {Record<string, unknown>} errandJob
 */
export async function runErrandDispatchEngine(errandJob) {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, skipped: true, reason: 'no_pg_pool' };
  if (!(await errandDispatchSchemaReady(pool))) {
    return { ok: false, skipped: true, reason: 'dispatch_schema_not_ready' };
  }

  const cfg = await getErrandAiDispatchConfigResolved({
    isRemoteConfigPostgres,
    getRemoteConfigPool,
  });
  if (cfg?.config?.enabled === false) {
    return { ok: false, skipped: true, reason: 'ai_dispatch_disabled' };
  }

  if (!isErrandListingEligibleForDispatch(errandJob)) {
    return { ok: false, skipped: true, reason: 'ineligible_listing' };
  }

  let dispatchJob =
    errandJob && typeof errandJob === 'object' ? { ...errandJob } : {};
  let { dep, dest, listingId, posterLoginId } = parseErrandListingGeo(dispatchJob);
  /** body 좌표 누락·0 오인 시 024 dep_lat/dep_geom 컬럼에서 재보강 */
  if (!dep && listingId) {
    const fromDb = await fetchErrandListingJob(listingId);
    if (fromDb && typeof fromDb === 'object') {
      dispatchJob = { ...dispatchJob, ...fromDb };
      ({ dep, dest, listingId, posterLoginId } = parseErrandListingGeo(dispatchJob));
    }
  }
  if (!dep || !listingId) {
    console.log('[ErrandDispatchEngine] skipped', {
      id: listingId || errandJob?.id,
      reason: 'missing_departure_coords',
      depLat: dispatchJob?.errandDepartureLat ?? dispatchJob?.dep_lat,
      depLng: dispatchJob?.errandDepartureLng ?? dispatchJob?.dep_lng,
    });
    return { ok: false, skipped: true, reason: 'missing_departure_coords' };
  }

  const radiusKm = Number(cfg?.config?.radiusKm);
  const stage1RadiusM =
    Number.isFinite(radiusKm) && radiusKm > 0
      ? Math.round(radiusKm * 1000)
      : ERRAND_DISPATCH_RADIUS_DEP_M;

  const exclude = posterLoginId ? [posterLoginId] : [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lock = await lockOrCreateDispatchRun(client, { listingId, dep, dest });
    if (lock.blocked) {
      await client.query('ROLLBACK');
      return { ok: false, skipped: true, reason: lock.reason, runId: lock.runId };
    }
    const runId = lock.runId;

    if (await errandDispatchOffersReady(pool)) {
      try {
        await supersedeOpenOffersForListing(client, listingId);
      } catch {
        /* 023 미적용 등 — 무시 */
      }
    }

    /** ── 3단계 비동기 루프 (순차 await — 트랜잭션 내 일관성) ── */
    const stage1 = await runDispatchStage1NearbyOnline({
      dep,
      excludeLoginIds: exclude,
      radiusM: stage1RadiusM,
    });

    const stage1Drivers = new Set(stage1.map((c) => c.driverLoginId));
    const stage2 = await runDispatchStage2RouteProximity({
      dep,
      excludeLoginIds: exclude,
      skipDriverIds: stage1Drivers,
      client,
      pool,
    });

    const mergedDrivers = new Set([...stage1Drivers, ...stage2.map((c) => c.driverLoginId)]);
    const stage3 = await runDispatchStage3DestinationLink({
      listingId,
      dep,
      dest,
      excludeLoginIds: exclude,
      existingDriverIds: mergedDrivers,
    });

    const byDriverBest = new Map();
    for (const c of [...stage1, ...stage2, ...stage3]) {
      const prev = byDriverBest.get(c.driverLoginId);
      if (!prev || c.score > prev.score) byDriverBest.set(c.driverLoginId, c);
    }
    const candidates = [...byDriverBest.values()].sort((a, b) => b.score - a.score);

    if (candidates.length === 0) {
      const freshOnline = await countFreshOnlineDrivers();
      const nearbyOnline = await findOnlineDriversNearPoint({
        lat: dep.lat,
        lng: dep.lng,
        radiusM: stage1RadiusM,
        excludeLoginIds: exclude,
        limit: 5,
      });
      console.log('[ErrandDispatchEngine] no_candidates_in_range', {
        listingId,
        radiusM: stage1RadiusM,
        stage1: stage1.length,
        stage2: stage2.length,
        stage3: stage3.length,
        freshOnlineDrivers: freshOnline,
        nearbyOnlineInRadius: nearbyOnline.length,
        hint:
          freshOnline === 0
            ? 'no_fresh_online_drivers_max_age'
            : nearbyOnline.length === 0
              ? 'drivers_outside_radius_or_stale_gps'
              : 'stage2_stage3_empty',
      });
    }

    await persistDispatchCandidates(client, runId, candidates);
    if (candidates.length === 0) {
      await client.query(
        `UPDATE errand_dispatch_runs
         SET status = 'completed', completed_at = now(), error_message = 'no_candidates_in_range'
         WHERE id = $1 AND status = 'running'`,
        [runId],
      );
    }
    await client.query('COMMIT');

    /** 웨이브·푸시는 COMMIT 이후 — 락 시간 최소화 */
    if (candidates.length > 0) {
      void startErrandDispatchOfferWaves({
        runId,
        listingId,
        candidates: candidates.map((c) => ({
          driverLoginId: c.driverLoginId,
          score: c.score,
        })),
      }).catch((e) => {
        console.warn(
          '[ErrandDispatchEngine] offer wave failed',
          e instanceof Error ? e.message : e,
        );
      });
    }

    return {
      ok: true,
      runId,
      listingId,
      candidateCount: candidates.length,
      stages: { stage1: stage1.length, stage2: stage2.length, stage3: stage3.length },
      candidates: candidates.map((c) => ({
        driverLoginId: c.driverLoginId,
        stage: c.stage,
        source: c.source,
        distanceM: c.distanceM,
        score: c.score,
      })),
    };
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : String(e);
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    try {
      await markDispatchRunFailed(pool, listingId, errMsg);
    } catch (markErr) {
      console.error('[ErrandDispatchEngine] failed to mark run failed', markErr);
    }
    console.error('[ErrandDispatchEngine]', e);
    return { ok: false, error: errMsg, listingId };
  } finally {
    client.release();
  }
}

/**
 * GET /api/errand/dispatch/:id
 * @param {string} listingId
 */
export async function getErrandDispatchResult(listingId) {
  return fetchDispatchSnapshot(listingId);
}
