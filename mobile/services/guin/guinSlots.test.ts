import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isRecruitListingFullyComplete,
  isRecruitPostingApplyClosed,
  isRecruitSlotsFull,
  recruitCompletedSlots,
  recruitFilledSlots,
  recruitRemainingSlots,
  recruitTotalSlots,
  reconcileRecruitOriginListingState,
} from './guinSlots';

test('recruitTotalSlots — posting 은 최소 1', () => {
  assert.equal(recruitTotalSlots({ type: 'posting', recruitTotal: 0 }), 1);
  assert.equal(recruitTotalSlots({ type: 'posting', recruitTotal: 3 }), 3);
});

test('recruitRemainingSlots — 정원·진행·완료 합산', () => {
  const row = {
    type: 'posting',
    recruitTotal: 3,
    recruitCurrent: 1,
    recruitCompletedCount: 1,
  };
  assert.equal(recruitRemainingSlots(row), 1);
});

test('isRecruitListingFullyComplete — 완료 건수가 정원 이상', () => {
  assert.equal(
    isRecruitListingFullyComplete({
      type: 'posting',
      recruitTotal: 2,
      recruitCompletedCount: 2,
    }),
    true,
  );
  assert.equal(
    isRecruitListingFullyComplete({
      type: 'posting',
      recruitTotal: 2,
      recruitCompletedCount: 1,
    }),
    false,
  );
});

test('isRecruitPostingApplyClosed — posting 은 완료 건수만 반영', () => {
  assert.equal(
    isRecruitPostingApplyClosed({
      type: 'posting',
      recruitTotal: 1,
      recruitCurrent: 1,
      recruitCompletedCount: 0,
    }),
    false,
  );
  assert.equal(
    isRecruitPostingApplyClosed({
      type: 'posting',
      recruitTotal: 1,
      recruitCompletedCount: 1,
    }),
    true,
  );
});

test('reconcileRecruitOriginListingState — 진행 슬롯 0이면 idle', () => {
  const out = reconcileRecruitOriginListingState({
    type: 'posting',
    status: '매칭중',
    recruitCurrent: 0,
  });
  assert.equal(out.status, '구인중');
  assert.equal((out as any).isMatching, false);
});

test('applyRecruitOriginSlotOnMatchComplete — 완료 시 recruitCompletedCount 증가', async () => {
  const { applyRecruitOriginSlotOnMatchComplete } = await import('./guinSlots');
  const origin = { type: 'posting', recruitTotal: 2, recruitCurrent: 1, recruitCompletedCount: 0 };
  const next = applyRecruitOriginSlotOnMatchComplete(origin);
  assert.equal((next as any).recruitCompletedCount, 1);
  assert.equal((next as any).recruitCurrent, 0);
});
