/**
 * 배민식 제안 웨이브 — COMMIT 후 호출. SSE + FCM 팬아웃.
 */

import { getRemoteConfigPool, isRemoteConfigPostgres } from '../dbUtils.mjs';
import { broadcastJobsEvent } from '../jobsEventsSse.mjs';
import { sendErrandAiProposalDataPush } from '../fcmPush.mjs';
import { getErrandAiDispatchConfigResolved } from './errandAiDispatchConfigUtils.mjs';
import {
  createOfferWave,
  expireStaleOffers,
  countActiveOfferedForListing,
  listingHasAcceptedDispatch,
  errandDispatchOffersReady,
  fetchErrandListingJob,
  getActiveOfferForDriver,
} from './errandDispatchOfferDb.mjs';
import { ERRAND_DISPATCH_OFFER_WAVE_SIZE } from './errandDispatchConstants.mjs';
import { attachErrandUiRouteCoordinates, prefetchErrandUiRouteForListing } from './errandUiRoute.mjs';

/** listingId → expire timer */
const expireTimers = new Map();

/**
 * @param {Array<{ id: number|string, driver_login_id: string, errand_listing_id: string, expires_at: Date|string, score?: number, wave?: number, run_id?: number }>} offers
 */
export function fanoutErrandDispatchOffers(offers) {
  const list = Array.isArray(offers) ? offers : [];
  if (!list.length) return;

  const loginIds = [
    ...new Set(list.map((o) => String(o.driver_login_id || '').trim().toLowerCase()).filter(Boolean)),
  ];
  if (!loginIds.length) return;

  const first = list[0];
  const listingId = String(first.errand_listing_id || '').trim();
  const expiresAt =
    first.expires_at instanceof Date
      ? first.expires_at.toISOString()
      : String(first.expires_at || '');

  const payload = {
    listingId,
    runId: first.run_id ?? null,
    wave: first.wave ?? null,
    expiresAt,
    offerIds: list.map((o) => o.id),
    targetLoginIds: loginIds,
  };

  broadcastJobsEvent('errand_dispatch_offer', payload, 'errand', loginIds);

  console.info('[errand-offer] sse fanout', {
    listingId,
    loginIds,
    offerIds: payload.offerIds,
    wave: payload.wave,
  });

  /**
   * 기사별로 Data-only FCM (offerId 가 기사마다 다름 — 멀티캐스트 단일 payload 금지).
   * noTokens / credentials / send fail 은 반드시 warn 로그.
   */
  for (const offer of list) {
    const loginId = String(offer.driver_login_id || '').trim().toLowerCase();
    if (!loginId) continue;
    const offerId = String(offer.id || '');
    const offerExpires =
      offer.expires_at instanceof Date
        ? offer.expires_at.toISOString()
        : String(offer.expires_at || expiresAt);
    void sendErrandAiProposalDataPush([loginId], {
      listingId,
      jobId: listingId,
      offerId,
      expiresAt: offerExpires,
      runId: offer.run_id != null ? String(offer.run_id) : '',
      wave: offer.wave != null ? String(offer.wave) : '',
    })
      .then((r) => {
        if (r?.skipped) {
          console.warn('[errand-offer] fcm skipped (credentials or ILKKUN_FCM_DISABLED)', {
            listingId,
            loginId,
            offerId,
            reason: r?.reason || 'fcm_unavailable',
          });
          return;
        }
        if (r?.noTokens) {
          console.warn('[errand-offer] fcm noTokens — driver must register FCM', {
            listingId,
            loginId,
            offerId,
            hint: 'POST /api/push/register',
          });
          return;
        }
        if ((r?.failed || 0) > 0 && (r?.sent || 0) === 0) {
          console.warn('[errand-offer] fcm all failed', {
            listingId,
            loginId,
            offerId,
            failed: r.failed,
            error: r?.error || null,
            invalid: r?.invalid || 0,
          });
          return;
        }
        console.info('[errand-offer] fcm sent', {
          listingId,
          loginId,
          offerId,
          sent: r?.sent || 0,
          failed: r?.failed || 0,
          tokenCount: r?.tokenCount || 0,
        });
      })
      .catch((e) => {
        console.warn('[errand-offer] fcm error', {
          listingId,
          loginId,
          offerId,
          error: e instanceof Error ? e.message : String(e),
        });
      });
  }
}

/**
 * @param {string} listingId
 * @param {number} timeoutSec
 * @param {number} runId
 * @param {Array<{ driverLoginId: string, score: number }>} candidates
 */
function scheduleWaveExpire(listingId, timeoutSec, runId, candidates) {
  const id = String(listingId || '').trim();
  if (!id) return;
  const prev = expireTimers.get(id);
  if (prev) clearTimeout(prev);
  const ms = Math.max(10_000, (Number(timeoutSec) || 30) * 1000) + 250;
  const timer = setTimeout(() => {
    expireTimers.delete(id);
    void advanceErrandDispatchOfferWave({ listingId: id, runId, candidates }).catch((e) => {
      console.warn(
        '[errand-offer] expire advance failed',
        e instanceof Error ? e.message : e,
      );
    });
  }, ms);
  if (typeof timer.unref === 'function') timer.unref();
  expireTimers.set(id, timer);
}

/**
 * 후보 목록을 run 기준으로 다시 로드 (재진출용)
 * @param {number} runId
 */
async function loadCandidatesForRun(runId) {
  const pool = getRemoteConfigPool();
  if (!pool || !Number.isFinite(runId)) return [];
  const { rows } = await pool.query(
    `SELECT driver_login_id, MAX(score) AS score
     FROM errand_dispatch_candidates
     WHERE run_id = $1
     GROUP BY driver_login_id
     ORDER BY score DESC`,
    [runId],
  );
  return rows.map((r) => ({
    driverLoginId: String(r.driver_login_id || '').toLowerCase(),
    score: Number(r.score) || 0,
  }));
}

/**
 * 엔진 COMMIT 직후 첫 웨이브
 * @param {{ runId: number, listingId: string, candidates: Array<{ driverLoginId: string, score: number }> }} input
 */
export async function startErrandDispatchOfferWaves(input) {
  const listingId = String(input.listingId || '').trim();
  const runId = Number(input.runId);
  if (!listingId || !Number.isFinite(runId)) {
    return { ok: false, reason: 'invalid_input' };
  }

  const cfg = await getErrandAiDispatchConfigResolved({
    isRemoteConfigPostgres,
    getRemoteConfigPool,
  });
  if (cfg?.config?.enabled === false) {
    return { ok: false, skipped: true, reason: 'ai_dispatch_disabled' };
  }

  const timeoutSec = Number(cfg?.config?.proposalTimeoutSec) || 30;
  const candidates = Array.isArray(input.candidates) ? input.candidates : [];

  const result = await createOfferWave({
    runId,
    listingId,
    candidates,
    timeoutSec,
    waveSize: ERRAND_DISPATCH_OFFER_WAVE_SIZE,
  });

  if (result.ok && result.offers?.length) {
    prefetchErrandUiRouteForListing(listingId);
    fanoutErrandDispatchOffers(result.offers);
    scheduleWaveExpire(listingId, timeoutSec, runId, candidates);
    console.info('[errand-offer] wave started', {
      listingId,
      runId,
      wave: result.wave,
      count: result.offers.length,
    });
  } else if (result.skipped) {
    console.log('[errand-offer] wave skipped', { listingId, reason: result.reason });
  }

  return result;
}

/**
 * 거절·TTL 만료 후 다음 웨이브
 * @param {{ listingId: string, runId?: number, candidates?: Array<{ driverLoginId: string, score: number }> }} input
 */
export async function advanceErrandDispatchOfferWave(input) {
  const listingId = String(input.listingId || '').trim();
  if (!listingId) return { ok: false, reason: 'invalid_listing' };

  const pool = getRemoteConfigPool();
  if (!pool || !(await errandDispatchOffersReady(pool))) {
    return { ok: false, reason: 'offers_schema_not_ready' };
  }

  await expireStaleOffers(pool, listingId);

  if (await listingHasAcceptedDispatch(pool, listingId)) {
    return { ok: true, skipped: true, reason: 'already_accepted' };
  }

  const active = await countActiveOfferedForListing(pool, listingId);
  if (active > 0) {
    return { ok: true, skipped: true, reason: 'wave_still_active' };
  }

  let runId = Number(input.runId);
  if (!Number.isFinite(runId)) {
    const { rows } = await pool.query(
      `SELECT id FROM errand_dispatch_runs
       WHERE errand_listing_id = $1 AND status = 'completed'
       ORDER BY id DESC LIMIT 1`,
      [listingId],
    );
    runId = Number(rows[0]?.id);
  }
  if (!Number.isFinite(runId)) {
    return { ok: false, reason: 'no_completed_run' };
  }

  const cfg = await getErrandAiDispatchConfigResolved({
    isRemoteConfigPostgres,
    getRemoteConfigPool,
  });
  if (cfg?.config?.enabled === false) {
    return { ok: false, skipped: true, reason: 'ai_dispatch_disabled' };
  }

  const timeoutSec = Number(cfg?.config?.proposalTimeoutSec) || 30;
  const candidates =
    Array.isArray(input.candidates) && input.candidates.length
      ? input.candidates
      : await loadCandidatesForRun(runId);

  const result = await createOfferWave({
    runId,
    listingId,
    candidates,
    timeoutSec,
    waveSize: ERRAND_DISPATCH_OFFER_WAVE_SIZE,
  });

  if (result.ok && result.offers?.length) {
    prefetchErrandUiRouteForListing(listingId);
    fanoutErrandDispatchOffers(result.offers);
    scheduleWaveExpire(listingId, timeoutSec, runId, candidates);
    console.info('[errand-offer] wave advanced', {
      listingId,
      runId,
      wave: result.wave,
      count: result.offers.length,
    });
  }

  return result;
}

/**
 * active offer + listing DTO
 * @param {string} driverLoginId
 */
export async function buildActiveOfferPayload(driverLoginId) {
  const offer = await getActiveOfferForDriver(driverLoginId);
  if (!offer) return { ok: true, offer: null, listing: null };

  const listing = await fetchErrandListingJob(String(offer.errand_listing_id || ''));
  const listingWithRoute = listing
    ? await attachErrandUiRouteCoordinates(listing, { waitMs: 3500 })
    : null;
  return {
    ok: true,
    offer: {
      id: offer.id,
      listingId: offer.errand_listing_id,
      runId: offer.run_id,
      wave: offer.wave,
      score: offer.score,
      expiresAt: offer.expires_at,
      offeredAt: offer.offered_at,
    },
    listing: listingWithRoute,
  };
}
