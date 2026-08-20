/**
 * 심부름 출발지 좌표 — body null + dep_lat 컬럼 / 프론트 폴백
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { jobFromPgRow } from '../../server/lib/dbUtils.mjs';
import { readErrandEndpointCoords } from './errandListingDisplay.ts';

test('jobFromPgRow — body null 좌표를 dep_lat 컬럼으로 보강', () => {
  const j = jobFromPgRow({
    id: 'e1',
    body: {
      category: '심부름',
      errandDepartureLat: null,
      errandDepartureLng: null,
      errandDestinationLat: null,
      errandDestinationLng: null,
    },
    dep_lat: 37.5665,
    dep_lng: 126.978,
    dest_lat: 37.57,
    dest_lng: 126.98,
  });
  assert.ok(j);
  assert.equal(j.errandDepartureLat, 37.5665);
  assert.equal(j.errandDepartureLng, 126.978);
  assert.equal(j.errandDestinationLat, 37.57);
  assert.equal(j.errandDestinationLng, 126.98);
});

test('readErrandEndpointCoords — dep_lat 폴백', () => {
  const c = readErrandEndpointCoords(
    { dep_lat: 37.5, dep_lng: 127.0, errandDepartureLat: null },
    'departure',
  );
  assert.deepEqual(c, { lat: 37.5, lng: 127.0 });
});

test('readErrandEndpointCoords — 0,0 은 무효', () => {
  assert.equal(
    readErrandEndpointCoords({ errandDepartureLat: 0, errandDepartureLng: 0 }, 'departure'),
    null,
  );
});
