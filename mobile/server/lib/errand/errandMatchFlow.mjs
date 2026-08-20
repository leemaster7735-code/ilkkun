/**
 * 심부름 매칭 · 운행 시작 — propose / confirm (트랜잭션 + SELECT FOR UPDATE)
 */

import { getRemoteConfigPool } from '../dbUtils.mjs';
import { normalizeLoginId, jobOwnerCandidates } from '../auth.mjs';
import { nowIso } from '../commonUtils.mjs';
import { isErrandOriginListingRow } from '../../../services/errand/errandMatchHistoryRules.mjs';
import { parseErrandListingGeo } from './errandDispatchEngine.mjs';
import {
  getErrandJobsStorageFlags,
  lockErrandListingForUpdate,
  upsertErrandListingWithClient,
} from './errandListingDb.mjs';
import {
  errandProposalsSchemaReady,
  upsertErrandProposal,
  getErrandProposalForDriver,
  finalizeErrandProposals,
  findAcceptedProposal,
  upsertActiveTripWithClient,
  readDriverLocationWithClient,
} from './errandMatchDb.mjs';
import { errandDispatchSchemaReady } from './errandDispatchDb.mjs';
import { fetchOsrmDrivingRoute, latLngLineToGeographyWkt } from './errandOsrmRoute.mjs';
import { fetchDrivingRouteForUi } from './errandUiRoute.mjs';

export { errandProposalsSchemaReady } from './errandMatchDb.mjs';

function normalizePriceKrw(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  const n = Number(digits);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function formatPayAmount(krw) {
  return Number(krw).toLocaleString('ko-KR');
}

function isListingAlreadyMatched(job) {
  const es = String(job?.errandStatus || '').trim().toLowerCase();
  const st = String(job?.status || '').trim();
  return (
    es === 'matched' ||
    es === 'completed' ||
    st === '매칭확정' ||
    st === '매칭완료' ||
    !!String(job?.errandDriverId || job?.errandMatchedDriverLoginId || '').trim()
  );
}

function isListingOwner(job, loginId) {
  const uid = normalizeLoginId(String(loginId || ''));
  if (!uid) return false;
  return jobOwnerCandidates(job).some((o) => normalizeLoginId(String(o)) === uid);
}

/**
 * @param {{ driverLoginId: string, listingId: string, price: number | string }} input
 */
export async function proposeErrandPrice(input) {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, status: 503, message: 'PostgreSQL pool 없음' };
  if (!(await errandProposalsSchemaReady(pool))) {
    return { ok: false, status: 503, message: '매칭 스키마(014)가 적용되지 않았습니다.' };
  }

  const listingId = String(input.listingId || '').trim();
  const driverLoginId = normalizeLoginId(String(input.driverLoginId || ''));
  const priceKrw = normalizePriceKrw(input.price);
  if (!listingId || !driverLoginId) {
    return { ok: false, status: 400, message: 'listingId 와 로그인이 필요합니다.' };
  }
  if (priceKrw == null) {
    return { ok: false, status: 400, message: 'price(양의 정수)가 필요합니다.' };
  }

  const storage = await getErrandJobsStorageFlags();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const job = await lockErrandListingForUpdate(client, listingId, storage);
    if (!job) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, message: '심부름 글을 찾을 수 없습니다.' };
    }
    if (!isErrandOriginListingRow(job)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 400, message: '심부름 원글이 아닙니다.' };
    }
    if (isListingOwner(job, driverLoginId)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 403, message: '본인 등록 글에는 제안할 수 없습니다.' };
    }
    if (isListingAlreadyMatched(job)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 409, message: '이미 매칭된 심부름입니다.' };
    }

    const accepted = await findAcceptedProposal(client, listingId);
    if (accepted) {
      await client.query('ROLLBACK');
      return {
        ok: false,
        status: 409,
        message: '이미 다른 기사와 매칭되었습니다.',
        matchedDriverLoginId: accepted.driver_login_id,
      };
    }

    const proposal = await upsertErrandProposal(client, {
      listingId,
      driverLoginId,
      priceKrw,
      meta: { source: 'api_errand_propose' },
    });

    if (proposal.status === 'accepted') {
      await client.query('ROLLBACK');
      return { ok: false, status: 409, message: '이미 확정된 제안입니다.' };
    }

    const digits = String(priceKrw);
    const nextJob = {
      ...job,
      status: '확정대기',
      isMatching: true,
      errandStatus: 'matching',
      errandApplicantSuggestedDigits: digits,
      errandCurrentOfferDigits: digits,
      matchRequesterUserId: driverLoginId,
      matchRequesterLoginId: driverLoginId,
      errandRunnerOfferCount: Math.max(Number(job.errandRunnerOfferCount || 0), 1),
      errandMatchRequestedAt: job.errandMatchRequestedAt || Date.now(),
      updatedAt: nowIso(),
    };
    await upsertErrandListingWithClient(client, nextJob, storage);

    await client.query('COMMIT');
    return {
      ok: true,
      listingId,
      proposal: {
        id: proposal.id,
        driverLoginId: proposal.driver_login_id,
        priceKrw: proposal.price_krw,
        status: proposal.status,
        updatedAt: proposal.updated_at,
      },
      listing: {
        status: nextJob.status,
        errandStatus: nextJob.errandStatus,
        errandCurrentOfferDigits: digits,
      },
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error('[proposeErrandPrice]', e);
    return { ok: false, status: 500, message: '금액 제시에 실패했습니다.' };
  } finally {
    client.release();
  }
}

/**
 * 자동차 동선 WKT — TMAP 승용차 우선, 실패 시 OSRM driving.
 * 기사 현재 위치 → 목적지 (없으면 출발지 → 목적지)
 * @param {{ dep: { lat: number, lng: number }, dest: { lat: number, lng: number } | null, driverLoginId: string, client: import('pg').PoolClient }} input
 */
async function buildActiveTripRouteWkt(input) {
  const dest = input.dest || input.dep;
  if (!dest) return null;

  const loc = await readDriverLocationWithClient(input.client, input.driverLoginId);
  const fromLat = loc ? Number(loc.lat) : input.dep.lat;
  const fromLng = loc ? Number(loc.lng) : input.dep.lng;
  if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng)) return null;

  const tmap = await fetchDrivingRouteForUi(fromLat, fromLng, dest.lat, dest.lng);
  if (tmap?.coordinates?.length >= 2) {
    return latLngLineToGeographyWkt(tmap.coordinates.map((p) => [p.lat, p.lng]));
  }
  const route = await fetchOsrmDrivingRoute(fromLat, fromLng, dest.lat, dest.lng);
  if (route?.coordinates?.length >= 2) {
    return latLngLineToGeographyWkt(route.coordinates);
  }
  return latLngLineToGeographyWkt([
    [fromLat, fromLng],
    [dest.lat, dest.lng],
  ]);
}

/**
 * @param {{ posterLoginId: string, listingId: string, driverId: string, finalPrice: number | string }} input
 */
export async function confirmErrandMatch(input) {
  const pool = getRemoteConfigPool();
  if (!pool) return { ok: false, status: 503, message: 'PostgreSQL pool 없음' };
  if (!(await errandProposalsSchemaReady(pool))) {
    return { ok: false, status: 503, message: '매칭 스키마(014)가 적용되지 않았습니다.' };
  }
  if (!(await errandDispatchSchemaReady(pool))) {
    return { ok: false, status: 503, message: '배차 스키마(012)가 적용되지 않았습니다.' };
  }

  const listingId = String(input.listingId || '').trim();
  const posterLoginId = normalizeLoginId(String(input.posterLoginId || ''));
  const driverLoginId = normalizeLoginId(String(input.driverId || input.driverLoginId || ''));
  const finalPriceKrw = normalizePriceKrw(input.finalPrice);
  if (!listingId || !posterLoginId || !driverLoginId) {
    return { ok: false, status: 400, message: 'listingId, driverId, 로그인이 필요합니다.' };
  }
  if (finalPriceKrw == null) {
    return { ok: false, status: 400, message: 'finalPrice(양의 정수)가 필요합니다.' };
  }

  const storage = await getErrandJobsStorageFlags();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const job = await lockErrandListingForUpdate(client, listingId, storage);
    if (!job) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, message: '심부름 글을 찾을 수 없습니다.' };
    }
    if (!isErrandOriginListingRow(job)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 400, message: '심부름 원글이 아닙니다.' };
    }
    if (!isListingOwner(job, posterLoginId)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 403, message: '등록자만 매칭을 확정할 수 있습니다.' };
    }

    const existingMatch = await findAcceptedProposal(client, listingId);
    if (existingMatch && existingMatch.driver_login_id !== driverLoginId) {
      await client.query('ROLLBACK');
      return {
        ok: false,
        status: 409,
        message: '이미 다른 기사와 매칭되었습니다.',
        matchedDriverLoginId: existingMatch.driver_login_id,
      };
    }
    if (isListingAlreadyMatched(job) && String(job.errandDriverId || job.errandMatchedDriverLoginId || '').toLowerCase() !== driverLoginId) {
      await client.query('ROLLBACK');
      return {
        ok: false,
        status: 409,
        message: '이미 매칭된 심부름입니다.',
        matchedDriverLoginId: String(job.errandDriverId || job.errandMatchedDriverLoginId || ''),
      };
    }

    const proposal = await getErrandProposalForDriver(client, listingId, driverLoginId);
    if (!proposal && !isListingAlreadyMatched(job)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, message: '해당 기사의 금액 제안이 없습니다.' };
    }

    await finalizeErrandProposals(client, { listingId, driverLoginId, finalPriceKrw });

    const digits = String(finalPriceKrw);
    const matchedAt = Date.now();
    const { dep, dest } = parseErrandListingGeo(job);
    const tripDest = dest || dep;

    const nextJob = {
      ...job,
      status: '매칭확정',
      isMatching: false,
      errandStatus: 'matched',
      errandDriverId: driverLoginId,
      errandMatchedDriverLoginId: driverLoginId,
      matchRequesterUserId: driverLoginId,
      matchRequesterLoginId: driverLoginId,
      matchedAt,
      errandDeadlineAt: 0,
      errandMatchRequestedAt: 0,
      payAmount: formatPayAmount(finalPriceKrw),
      errandCurrentOfferDigits: digits,
      errandApplicantSuggestedDigits: digits,
      errandExecutionStarted: true,
      updatedAt: nowIso(),
    };
    await upsertErrandListingWithClient(client, nextJob, storage);

    let activeTrip = null;
    if (tripDest) {
      const routeWkt = dep
        ? await buildActiveTripRouteWkt({
            dep,
            dest: tripDest,
            driverLoginId,
            client,
          })
        : null;
      activeTrip = await upsertActiveTripWithClient(client, {
        driverLoginId,
        errandListingId: listingId,
        destLat: tripDest.lat,
        destLng: tripDest.lng,
        routeWkt,
      });
    }

    await client.query('COMMIT');
    return {
      ok: true,
      listingId,
      driverLoginId,
      finalPriceKrw,
      listing: {
        status: nextJob.status,
        errandStatus: nextJob.errandStatus,
        errandDriverId: driverLoginId,
        payAmount: nextJob.payAmount,
        matchedAt,
      },
      activeTrip: activeTrip
        ? {
            id: activeTrip.id,
            driverLoginId: activeTrip.driver_login_id,
            errandListingId: activeTrip.errand_listing_id,
            status: activeTrip.status,
            startedAt: activeTrip.started_at,
            hasRoute: true,
          }
        : null,
    };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error('[confirmErrandMatch]', e);
    return { ok: false, status: 500, message: '매칭 확정에 실패했습니다.' };
  } finally {
    client.release();
  }
}
