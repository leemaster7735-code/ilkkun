import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractTrailingLotToken,
  normalizeAddressForGeocode,
  pickPreferredGeocodeItemIndex,
  shouldPreferFreshGeocodeForAddress,
  spaceGluedKoreanLotNumbers,
} from './geocodeNormalize.ts';

test('space glued jibun: 미아동42-74 → 미아동 42-74', () => {
  assert.equal(spaceGluedKoreanLotNumbers('미아동42-74'), '미아동 42-74');
  assert.equal(normalizeAddressForGeocode('미아동42-74'), '미아동 42-74');
});

test('thin/glued jibun prefers fresh geocode', () => {
  assert.equal(shouldPreferFreshGeocodeForAddress('미아동42-74'), true);
  assert.equal(shouldPreferFreshGeocodeForAddress('미아동 42-74'), true);
  assert.equal(shouldPreferFreshGeocodeForAddress('서울 강북구 미아동 42-74'), false);
});

test('lot token and preferred geocode pick', () => {
  assert.equal(extractTrailingLotToken('미아동 42-74'), '42-74');
  const items = [
    { jibunAddress: '서울특별시 강북구 미아동 197-1' },
    { jibunAddress: '서울특별시 강북구 미아동 42-74' },
  ];
  const idx = pickPreferredGeocodeItemIndex(items, '미아동 42-74', () => true);
  assert.equal(idx, 1);
  const onlyWrong = [{ jibunAddress: '서울특별시 강북구 미아동 197-1' }];
  assert.equal(pickPreferredGeocodeItemIndex(onlyWrong, '미아동 42-74', () => true), -1);
});

test('ensureKoreanAdminPrefix', async () => {
  const { ensureKoreanAdminPrefix } = await import('./geocodeNormalize.ts');
  assert.equal(
    ensureKoreanAdminPrefix('미아동42-74', '서울', '강북구'),
    '서울 강북구 미아동 42-74',
  );
  assert.equal(
    ensureKoreanAdminPrefix('서울 강북구 미아동 42-74', '서울', '강북구'),
    '서울 강북구 미아동 42-74',
  );
});
