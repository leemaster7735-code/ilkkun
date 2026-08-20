/**
 * 심부름 AI GPS 반경 — 현위치→출발지 3km + 오래된 순 큐
 */
import assert from 'node:assert/strict';
import test from 'node:test';

const ERRAND_AI_AUTO_DISPATCH_RADIUS_KM = 3;

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getErrandDepartureLatLng(job) {
  const lat = Number(job?.errandDepartureLat);
  const lng = Number(job?.errandDepartureLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function isErrandDepartureWithinAiRadiusOfViewer(
  job,
  viewer,
  radiusKm = ERRAND_AI_AUTO_DISPATCH_RADIUS_KM,
) {
  if (!viewer) return false;
  const dep = getErrandDepartureLatLng(job);
  if (!dep) return false;
  return haversineKm(dep.lat, dep.lng, viewer.lat, viewer.lng) <= radiusKm;
}

function errandAiListingAgeMs(job) {
  const c = Number(job?.listingReceivedAt || job?.createdAt || 0);
  return Number.isFinite(c) && c > 0 ? c : Number.MAX_SAFE_INTEGER;
}

function sortErrandJobsOldestFirst(jobs) {
  return [...jobs].sort((a, b) => errandAiListingAgeMs(a) - errandAiListingAgeMs(b));
}

test('haversineKm — 동일 좌표는 0', () => {
  assert.equal(haversineKm(37.5, 127.0, 37.5, 127.0), 0);
});

test('AI 반경 — 출발지 3km 이내만 제안', () => {
  const viewer = { lat: 37.5665, lng: 126.978 };
  const near = { errandDepartureLat: 37.5665, errandDepartureLng: 126.978 };
  const far = { errandDepartureLat: 37.5665, errandDepartureLng: 127.1 };
  assert.equal(isErrandDepartureWithinAiRadiusOfViewer(near, viewer), true);
  assert.ok(haversineKm(37.5665, 126.978, 37.5665, 127.1) > ERRAND_AI_AUTO_DISPATCH_RADIUS_KM);
  assert.equal(isErrandDepartureWithinAiRadiusOfViewer(far, viewer), false);
});

test('오래된 건 우선 정렬', () => {
  const jobs = [
    { id: 'b', listingReceivedAt: 200 },
    { id: 'a', listingReceivedAt: 100 },
    { id: 'c', listingReceivedAt: 300 },
  ];
  assert.deepEqual(
    sortErrandJobsOldestFirst(jobs).map((j) => j.id),
    ['a', 'b', 'c'],
  );
});
