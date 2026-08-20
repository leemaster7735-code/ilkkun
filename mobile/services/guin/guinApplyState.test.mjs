import assert from 'node:assert/strict';
import test from 'node:test';

import {
  hasUserPendingApplicationForOrigin,
  resolveListingApplyButtonState,
} from './guinApplyState.ts';

test('구인 MH 행이 있으면 같은 원글 재신청을 막는다', () => {
  const originId = '1001';
  const viewer = { userName: 'worker1', authUserId: 'u-wkr-1' };
  const items = [
    { id: originId, type: 'posting', status: '매칭중', recruitCurrent: 1 },
    {
      id: `mh_recruit_${originId}_u-wkr-1`,
      isMatchHistory: true,
      matchOriginId: originId,
      matchRequesterUserId: 'u-wkr-1',
      status: '구인매칭진행',
      matchWindowExpiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
    },
  ];
  assert.equal(hasUserPendingApplicationForOrigin(originId, items, viewer), true);
  const btn = resolveListingApplyButtonState('구인', originId, items, viewer);
  assert.equal(btn.alreadyApplied, true);
  assert.equal(btn.disabled, true);
  assert.equal(btn.label, '구인매칭 진행중');
});

test('만료된 구인 MH 는 재신청을 막지 않는다', () => {
  const originId = '1002';
  const viewer = { userName: 'worker1', authUserId: 'u-wkr-1' };
  const items = [
    { id: originId, type: 'posting', status: '구인중', recruitCurrent: 0 },
    {
      id: `mh_recruit_${originId}_u-wkr-1`,
      isMatchHistory: true,
      matchOriginId: originId,
      matchRequesterUserId: 'u-wkr-1',
      status: '구인매칭진행',
      matchWindowExpiresAt: new Date(Date.now() - 60_000).toISOString(),
    },
  ];
  assert.equal(hasUserPendingApplicationForOrigin(originId, items, viewer), false);
});
