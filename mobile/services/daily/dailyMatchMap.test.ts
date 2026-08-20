import assert from 'node:assert/strict';
import test from 'node:test';

import { buildDailyListingDetailMapProps } from './dailyMatchMap';
import { listingHasMenuRegistrationAddress } from '../map/recruitListingMapShared';

const WORK_ADDR = '서울특별시 마포구 월드컵북로 396';
const SIGNUP_ADDR = '경기도 수원시 영통구 광교중앙로 123';

test('listingHasMenuRegistrationAddress — recruitWork* 있으면 true', () => {
  assert.equal(
    listingHasMenuRegistrationAddress({ recruitWorkRoad: WORK_ADDR, type: 'posting' }),
    true,
  );
});

test('listingHasMenuRegistrationAddress — seeker 는 false', () => {
  assert.equal(listingHasMenuRegistrationAddress({ type: 'seeker', address: SIGNUP_ADDR }), false);
});

test('buildDailyListingDetailMapProps — 등록 주소=출발·도착 동일', () => {
  const props = buildDailyListingDetailMapProps({
    item: { recruitWorkRoad: WORK_ADDR, type: 'posting' },
    isOwner: true,
  });
  assert.equal(props.workplaceAddress, WORK_ADDR);
  assert.equal(props.originAddress, WORK_ADDR);
  assert.equal(props.routeLineHidden, true);
  assert.equal(props.showMap, true);
});

test('buildDailyListingDetailMapProps — seeker 는 가입 주소', () => {
  const props = buildDailyListingDetailMapProps({
    item: { type: 'seeker' },
    isOwner: true,
    registrantSignupAddress: SIGNUP_ADDR,
  });
  assert.equal(props.workplaceAddress, SIGNUP_ADDR);
  assert.equal(props.originAddress, SIGNUP_ADDR);
  assert.equal(props.routeLineHidden, true);
});
