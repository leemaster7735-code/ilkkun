import { test } from 'node:test';
import assert from 'node:assert/strict';

import { albaPageRules } from './albaPageRules.ts';

const row = { id: 4, type: 'posting', employmentType: '아르바이트', name: 'employer1', authorUserId: 'u-emp-1' };

test('아르바이트: 누구나 등록 가능', () => {
  assert.equal(albaPageRules.registerRole, 'any');
});

test('아르바이트: 누구나 상세 열람 가능', () => {
  const employer = { userName: 'employer2', authUserId: 'u-emp-2', role: 'EMPLOYER' };
  const worker = { userName: 'worker1', authUserId: 'u-wkr-1', role: 'WORKER' };
  assert.equal(albaPageRules.canOpenDetail(row, employer).allowed, true);
  assert.equal(albaPageRules.canOpenDetail(row, worker).allowed, true);
});

test('아르바이트: 신청자 1명 이상 → 매칭중 표시', () => {
  assert.equal(
    albaPageRules.isCardMatching({ ...row, recruitCurrent: 1 }),
    true,
  );
});

test('아르바이트: 모집 2명 - 신청 2명 = 모집인원 0명', () => {
  assert.equal(
    albaPageRules.remainingHeadcountLabel({ recruitTotal: 2, recruitCurrent: 2 }),
    '모집인원 0명',
  );
});
