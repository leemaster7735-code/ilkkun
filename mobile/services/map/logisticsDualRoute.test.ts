import assert from 'node:assert/strict';
import test from 'node:test';

import { hasServerNaviRoad, snapUiRouteToEndpoints } from './logisticsDualRoute';

test('hasServerNaviRoad — 빈 값·2점 미만은 네비 도로망 아님', () => {
  assert.equal(hasServerNaviRoad(null), false);
  assert.equal(hasServerNaviRoad([]), false);
  assert.equal(hasServerNaviRoad([{ lat: 37.5, lng: 127.0 }]), false);
});

test('hasServerNaviRoad — TMAP polyline 이 있으면 true', () => {
  assert.equal(
    hasServerNaviRoad([
      { lat: 37.5, lng: 127.0 },
      { lat: 37.51, lng: 127.02 },
      { lat: 37.52, lng: 127.03 },
    ]),
    true,
  );
});

test('snapUiRouteToEndpoints — 도로망 없어도 끝점은 직선 2점 (네비 판정에는 쓰지 않음)', () => {
  const from = { lat: 37.5, lng: 127.0 };
  const to = { lat: 37.6, lng: 127.1 };
  const snapped = snapUiRouteToEndpoints([], from, to);
  assert.equal(snapped.length, 2);
  assert.equal(hasServerNaviRoad([]), false);
});
