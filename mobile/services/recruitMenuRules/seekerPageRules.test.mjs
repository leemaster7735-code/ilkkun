import { test } from 'node:test';
import assert from 'node:assert/strict';

import { seekerPageRules } from './seekerPageRules.ts';

const ownerRow = { id: 2, type: 'seeker', name: 'worker1', authorUserId: 'u-wkr-1' };
const ownerViewer = { userName: 'worker1', authUserId: 'u-wkr-1', role: 'WORKER' };
const otherWorker = { userName: 'worker2', authUserId: 'u-wkr-2', role: 'WORKER' };
const employerViewer = { userName: 'employer1', authUserId: 'u-emp-1', role: 'EMPLOYER' };

test('구직: 개인회원만 등록 가능', () => {
  assert.equal(seekerPageRules.registerRole, 'worker');
});

test('구직: 본인 글은 상세 열람 가능', () => {
  assert.equal(seekerPageRules.canOpenDetail(ownerRow, ownerViewer).allowed, true);
});

test('구직: 다른 개인회원은 상세 차단', () => {
  assert.equal(seekerPageRules.canOpenDetail(ownerRow, otherWorker).allowed, false);
});

test('구직: 기업회원은 매칭 신청을 위해 상세 열람 가능', () => {
  assert.equal(seekerPageRules.canOpenDetail(ownerRow, employerViewer).allowed, true);
});

test('구직: 등록 역할은 개인회원(worker) — 매칭은 기업회원 전용(클라이언트/서버 게이트)', () => {
  assert.equal(seekerPageRules.registerRole, 'worker');
  // 매칭 게이트는 gujikMenuRules.canMatchOnGujikMenu / gujikMatchBlockedReason / match-confirm 403
});

test('구직: 신청자 1명 이상 → 매칭중 표시', () => {
  assert.equal(
    seekerPageRules.isCardMatching({ ...ownerRow, recruitCurrent: 1 }),
    true,
  );
});

test('구직: 모집 1명 - 신청 1명 = 구직인원 0명(개인 등록 메뉴)', () => {
  assert.equal(
    seekerPageRules.remainingHeadcountLabel({ recruitTotal: 1, recruitCurrent: 1 }),
    '구직인원 0명',
  );
});
