import { test } from 'node:test';
import assert from 'node:assert/strict';

import { recruitPageRules } from './recruitPageRules.ts';

const ownerRow = { id: 1, type: 'posting', name: 'employer1', authorUserId: 'u-emp-1' };
const ownerViewer = { userName: 'employer1', authUserId: 'u-emp-1', role: 'EMPLOYER' };
const otherEmployer = { userName: 'employer2', authUserId: 'u-emp-2', role: 'EMPLOYER' };
const workerViewer = { userName: 'worker1', authUserId: 'u-wkr-1', role: 'WORKER' };

test('구인: 기업회원만 등록 가능', () => {
  assert.equal(recruitPageRules.registerRole, 'employer');
});

test('구인: 본인 글은 상세 열람 가능', () => {
  const d = recruitPageRules.canOpenDetail(ownerRow, ownerViewer);
  assert.equal(d.allowed, true);
});

test('구인: 다른 기업의 글은 상세 차단', () => {
  const d = recruitPageRules.canOpenDetail(ownerRow, otherEmployer);
  assert.equal(d.allowed, false);
});

test('구인: 개인회원은 매칭 신청을 위해 상세 열람 가능', () => {
  const d = recruitPageRules.canOpenDetail(ownerRow, workerViewer);
  assert.equal(d.allowed, true);
});

test('구인: 신청자 0명 → 매칭중 표시 X', () => {
  assert.equal(
    recruitPageRules.isCardMatching({ ...ownerRow, recruitCurrent: 0, status: '구인중' }),
    false,
  );
});

test('구인: 신청자 1명 이상 → 매칭중 표시', () => {
  assert.equal(
    recruitPageRules.isCardMatching({ ...ownerRow, recruitCurrent: 1, status: '구인중' }),
    true,
  );
});

test('구인: 진행중 매칭내역 카드 → 매칭중 표시', () => {
  assert.equal(
    recruitPageRules.isCardMatching({ isMatchHistory: true, status: '확정대기' }),
    true,
  );
});

test('구인: 모집 3명 - 신청 1명 = 모집인원 2명', () => {
  assert.equal(
    recruitPageRules.remainingHeadcountLabel({ recruitTotal: 3, recruitCurrent: 1 }),
    '모집인원 2명',
  );
});
