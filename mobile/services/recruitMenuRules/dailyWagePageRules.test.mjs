import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dailyWagePageRules } from './dailyWagePageRules.ts';

const row = { id: 3, type: 'posting', employmentType: '일당', name: 'employer1', authorUserId: 'u-emp-1' };

test('일당: 누구나 등록 가능', () => {
  assert.equal(dailyWagePageRules.registerRole, 'any');
});

test('일당: 누구나 상세 열람 가능', () => {
  const employer = { userName: 'employer2', authUserId: 'u-emp-2', role: 'EMPLOYER' };
  const worker = { userName: 'worker1', authUserId: 'u-wkr-1', role: 'WORKER' };
  assert.equal(dailyWagePageRules.canOpenDetail(row, employer).allowed, true);
  assert.equal(dailyWagePageRules.canOpenDetail(row, worker).allowed, true);
});

test('일당: 신청자 1명 이상 → 매칭중 표시', () => {
  assert.equal(
    dailyWagePageRules.isCardMatching({ ...row, recruitCurrent: 1 }),
    true,
  );
});

test('일당: 모집 3명 - 신청 2명 = 모집인원 1명', () => {
  assert.equal(
    dailyWagePageRules.remainingHeadcountLabel({ recruitTotal: 3, recruitCurrent: 2 }),
    '모집인원 1명',
  );
});
