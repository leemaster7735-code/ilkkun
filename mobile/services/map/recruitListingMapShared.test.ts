import test from 'node:test';
import assert from 'node:assert/strict';
import { buildListingDetailMapRenderPlan } from './recruitListingMapShared';

const workerGeo = { lat: 37.5, lng: 127.0 };
const corpGeo = { lat: 37.6108543, lng: 127.0314086 };

test('buildListingDetailMapRenderPlan — owner single 출발지', () => {
  const plan = buildListingDetailMapRenderPlan({
    isOwner: true,
    originAddress: '서울 강북구 월계로',
    originCoords: workerGeo,
    destAddress: '',
  });
  assert.equal(plan.twoPointRoute, false);
  assert.equal(plan.badgeLabel, '출발지');
  assert.deepEqual(plan.pinCoords, workerGeo);
});

test('buildListingDetailMapRenderPlan — viewer two-point 출발/도착', () => {
  const plan = buildListingDetailMapRenderPlan({
    isOwner: false,
    originAddress: '서울 강북구 월계로',
    originCoords: workerGeo,
    destAddress: '서울 강북구 노해로 3',
    destCoords: corpGeo,
  });
  assert.equal(plan.twoPointRoute, true);
  assert.equal(plan.badgeLabel, '도착지');
  assert.equal(plan.originAddress, '서울 강북구 월계로');
  assert.deepEqual(plan.pinCoords, corpGeo);
});

test('buildListingDetailMapRenderPlan — viewer dest only never labels origin as 도착지', () => {
  const plan = buildListingDetailMapRenderPlan({
    isOwner: false,
    originAddress: '서울 강북구 월계로',
    originCoords: workerGeo,
    destAddress: '',
  });
  assert.equal(plan.twoPointRoute, false);
  assert.equal(plan.badgeLabel, '출발지');
  assert.equal(plan.pinAddress, '서울 강북구 월계로');
});
