/**
 * 진행 중 자동차 동선 이탈 → TMAP(차) 재계산.
 * 모바일은 위치만 올리고, 판정·경로 생성은 서버/DB 가 한다.
 */

import { fetchDrivingRouteForUi, downsampleLatLngs, parseUiRouteCoordinates } from './errandUiRoute.mjs';
import { latLngLineToGeographyWkt } from './errandOsrmRoute.mjs';
import {
  readInProgressTripOffRoute,
  replaceActiveTripRouteGeom,
} from './errandDriverLocationDb.mjs';
import { broadcastJobsEvent, broadcastJobsListRefresh } from '../jobsEventsSse.mjs';

/** 동선에서 이 거리 이상 벗어나면 이탈 */
const OFF_ROUTE_M = 80;
/** TMAP 폭주·발열 방지 */
const REROUTE_THROTTLE_MS = 25_000;

/** @type {Map<string, number>} */
const lastRerouteAt = new Map();
/** @type {Set<string>} */
const rerouteInflight = new Set();

function tryAcquireReroute(driverLoginId) {
  const id = String(driverLoginId || '').trim().toLowerCase();
  if (!id) return false;
  const now = Date.now();
  const prev = lastRerouteAt.get(id) || 0;
  if (now - prev < REROUTE_THROTTLE_MS) return false;
  if (rerouteInflight.has(id)) return false;
  lastRerouteAt.set(id, now);
  rerouteInflight.add(id);
  return true;
}

function releaseReroute(driverLoginId) {
  rerouteInflight.delete(String(driverLoginId || '').trim().toLowerCase());
}

/**
 * 위치 POST 이후 백그라운드 — 응답을 막지 않는다.
 * @param {{ driverLoginId: string, lat: number, lng: number }} input
 */
export async function maybeRerouteActiveTrip(input) {
  const driverLoginId = String(input?.driverLoginId || '').trim().toLowerCase();
  const lat = Number(input?.lat);
  const lng = Number(input?.lng);
  if (!driverLoginId || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const trip = await readInProgressTripOffRoute(driverLoginId, lat, lng);
  if (!trip) return null;

  const destLat = Number(trip.dest_lat);
  const destLng = Number(trip.dest_lng);
  if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) return null;

  const distanceM = trip.distance_m == null ? null : Number(trip.distance_m);
  const offRoute = distanceM == null || !Number.isFinite(distanceM) || distanceM > OFF_ROUTE_M;
  if (!offRoute) return { skipped: true, reason: 'on_route', distanceM };

  if (!tryAcquireReroute(driverLoginId)) {
    return { skipped: true, reason: 'throttled', distanceM };
  }

  try {
    const route = await fetchDrivingRouteForUi(lat, lng, destLat, destLng);
    if (!route?.coordinates || route.coordinates.length < 2) {
      return { skipped: true, reason: 'no_route', distanceM };
    }

    const latLngPairs = route.coordinates.map((p) => [p.lat, p.lng]);
    const wkt = latLngLineToGeographyWkt(latLngPairs);
    if (wkt) {
      await replaceActiveTripRouteGeom(driverLoginId, trip.errand_listing_id, wkt);
    }

    const coordinates = downsampleLatLngs(parseUiRouteCoordinates(route.coordinates));
    const listingId = String(trip.errand_listing_id || '').trim();
    await persistLiveRouteOnListing(listingId, coordinates, route.provider);

    broadcastJobsEvent(
      'errand_route_update',
      {
        listingId,
        uiRouteCoordinates: coordinates,
        provider: route.provider,
        distanceM: route.distanceM,
        offRouteDistanceM: distanceM,
      },
      'errand',
    );
    broadcastJobsListRefresh('errand.live_reroute', { jobId: listingId, menuKey: 'errand' }, 'errand');

    console.info('[errand-live-reroute] car route replaced', {
      driverLoginId,
      listingId,
      offRouteDistanceM: distanceM,
      points: coordinates.length,
      provider: route.provider,
    });
    return { ok: true, listingId, points: coordinates.length, distanceM };
  } catch (e) {
    console.warn('[errand-live-reroute] failed', e instanceof Error ? e.message : e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    releaseReroute(driverLoginId);
  }
}

/**
 * @param {string} listingId
 * @param {{ lat: number, lng: number }[]} coordinates
 * @param {string} provider
 */
async function persistLiveRouteOnListing(listingId, coordinates, provider) {
  const id = String(listingId || '').trim();
  if (!id || !Array.isArray(coordinates) || coordinates.length < 2) return;
  try {
    const { fetchErrandListingJob } = await import('./errandDispatchOfferDb.mjs');
    const { upsertJobToPostgres } = await import('../jobsDbOps.mjs');
    const { normalizeJob } = await import('../jobUtils.mjs');
    const listing = await fetchErrandListingJob(id);
    if (!listing) return;
    const next = {
      ...listing,
      uiRouteCoordinates: coordinates,
      uiRouteLive: true,
      uiRouteProvider: provider || listing.uiRouteProvider,
      uiRouteComputedAt: new Date().toISOString(),
    };
    await upsertJobToPostgres(normalizeJob(next), { menuKey: 'errand' });
  } catch (e) {
    console.warn('[errand-live-reroute] persist listing failed', e instanceof Error ? e.message : e);
  }
}
