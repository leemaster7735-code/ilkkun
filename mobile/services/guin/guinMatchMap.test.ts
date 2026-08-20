import assert from 'node:assert/strict';
import test from 'node:test';

import { buildGuinListingDetailMapProps, buildGuinMatchDetailMapProps } from './guinMatchMap';

const WORKPLACE = '서울특별시 강남구 테헤란로 1';
const APPLICANT_HOME = '경기도 성남시 분당구 정자동 100';

test('buildGuinListingDetailMapProps — 근무지(recruitWork*)만 도착지', () => {
  const props = buildGuinListingDetailMapProps({
    item: {
      recruitWorkRoad: WORKPLACE,
      type: 'posting',
    },
    isOwner: true,
  });
  assert.equal(props.workplaceAddress, WORKPLACE);
  assert.equal(props.originAddress, '');
  assert.equal(props.showMap, true);
  assert.equal(props.routeLineHidden, true);
});

test('buildGuinListingDetailMapProps — 주소 없으면 지도 숨김(폴백 geocode 방지)', () => {
  const props = buildGuinListingDetailMapProps({
    item: { addressListSummary: '—', type: 'posting' },
    isOwner: true,
  });
  assert.equal(props.workplaceAddress, '');
  assert.equal(props.showMap, false);
});

test('buildGuinListingDetailMapProps — stored geo 있으면 주소 없어도 지도 표시', () => {
  const props = buildGuinListingDetailMapProps({
    item: { geo: { lat: 37.5, lng: 127.0 }, type: 'posting' },
    isOwner: true,
  });
  assert.equal(props.showMap, true);
  assert.deepEqual(props.workplaceCoords, { lat: 37.5, lng: 127.0 });
});

test('buildGuinMatchDetailMapProps — mhRow 없음이면 지도 숨김', () => {
  const props = buildGuinMatchDetailMapProps({
    mhRow: null as unknown as Record<string, unknown>,
    originRow: null,
    isOwner: false,
    isApplicant: true,
  });
  assert.equal(props.workplaceAddress, '');
  assert.equal(props.originAddress, '');
  assert.equal(props.showMap, false);
  assert.equal(props.routeLineHidden, true);
});

test('buildGuinMatchDetailMapProps — 근무지만 있으면 지도 표시·경로선 숨김', () => {
  const props = buildGuinMatchDetailMapProps({
    mhRow: { id: 'mh-1', matchRequesterUserId: 'user-a' },
    originRow: { recruitWorkRoad: WORKPLACE },
    isOwner: true,
    isApplicant: false,
  });
  assert.equal(props.workplaceAddress, WORKPLACE);
  assert.equal(props.originAddress, '');
  assert.equal(props.showMap, true);
  assert.equal(props.routeLineHidden, true);
});

test('buildGuinMatchDetailMapProps — 출발·도착 모두 지오코딩 가능하면 경로선 표시', () => {
  const props = buildGuinMatchDetailMapProps({
    mhRow: {
      id: 'mh-2',
      matchRequesterUserId: 'user-a',
      matchRequesterSignupAddress: APPLICANT_HOME,
    },
    originRow: { recruitWorkRoad: WORKPLACE },
    isOwner: true,
    isApplicant: false,
    applicantSignupAddress: APPLICANT_HOME,
  });
  assert.equal(props.workplaceAddress, WORKPLACE);
  assert.equal(props.originAddress, APPLICANT_HOME);
  assert.equal(props.showMap, true);
  assert.equal(props.routeLineHidden, false);
});
