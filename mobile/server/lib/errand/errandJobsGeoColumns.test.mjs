/**
 * 024 정규화 컬럼 투영 — 단위 스모크 (node --test)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { projectErrandJobGeoColumns } from './errandJobsGeoColumns.mjs';

test('projectErrandJobGeoColumns: departure + destination + deadline ms', () => {
  const g = projectErrandJobGeoColumns({
    errandDepartureLat: 37.5,
    errandDepartureLng: 127.0,
    errandDestinationLat: 37.6,
    errandDestinationLng: 127.1,
    status: '대기중',
    errandStatus: 'open',
    errandListingDeadlineAt: 1_700_000_000_000,
  });
  assert.equal(g.depLat, 37.5);
  assert.equal(g.depLng, 127.0);
  assert.equal(g.destLat, 37.6);
  assert.equal(g.statusEnum, '대기중');
  assert.ok(g.listingDeadlineAt instanceof Date);
  assert.equal(g.listingDeadlineAt.getTime(), 1_700_000_000_000);
});

test('projectErrandJobGeoColumns: 0,0 좌표는 NULL', () => {
  const g = projectErrandJobGeoColumns({
    errandDepartureLat: 0,
    errandDepartureLng: 0,
  });
  assert.equal(g.depLat, null);
  assert.equal(g.depLng, null);
});

test('projectErrandJobGeoColumns: 잘못된 문자열은 NULL', () => {
  const g = projectErrandJobGeoColumns({
    errandDepartureLat: 'abc',
    errandDepartureLng: 127,
  });
  assert.equal(g.depLat, null);
});
