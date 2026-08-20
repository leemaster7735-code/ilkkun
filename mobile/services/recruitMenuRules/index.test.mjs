/**
 * dispatcher 회귀 테스트 — 페이지명 → 모듈 매핑이 4개 모두 정확한지.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  canOpenRecruitMenuDetail,
  canRegisterOnRecruitMenu,
  getRecruitMenuRulesByPageTitle,
  isRecruitMenuPageTitle,
  recruitMenuRemainingHeadcountLabel,
} from './index.ts';

test('isRecruitMenuPageTitle: 4개만 인정', () => {
  assert.equal(isRecruitMenuPageTitle('구인'), true);
  assert.equal(isRecruitMenuPageTitle('구직'), true);
  assert.equal(isRecruitMenuPageTitle('일당'), true);
  assert.equal(isRecruitMenuPageTitle('아르바이트'), true);
  assert.equal(isRecruitMenuPageTitle('심부름'), false);
  assert.equal(isRecruitMenuPageTitle(''), false);
});

test('dispatcher: 페이지명으로 정확한 모듈 반환', () => {
  assert.equal(getRecruitMenuRulesByPageTitle('구인').pageTitle, '구인');
  assert.equal(getRecruitMenuRulesByPageTitle('구직').pageTitle, '구직');
  assert.equal(getRecruitMenuRulesByPageTitle('일당').pageTitle, '일당');
  assert.equal(getRecruitMenuRulesByPageTitle('아르바이트').pageTitle, '아르바이트');
  assert.equal(getRecruitMenuRulesByPageTitle('알 수 없음'), null);
});

test('canRegisterOnRecruitMenu: 구인=기업만, 구직=개인만, 일당/알바=누구나', () => {
  assert.equal(canRegisterOnRecruitMenu('구인', 'EMPLOYER'), true);
  assert.equal(canRegisterOnRecruitMenu('구인', 'WORKER'), false);
  assert.equal(canRegisterOnRecruitMenu('구직', 'WORKER'), true);
  assert.equal(canRegisterOnRecruitMenu('구직', 'EMPLOYER'), false);
  assert.equal(canRegisterOnRecruitMenu('일당', 'EMPLOYER'), true);
  assert.equal(canRegisterOnRecruitMenu('일당', 'WORKER'), true);
  assert.equal(canRegisterOnRecruitMenu('아르바이트', 'EMPLOYER'), true);
  assert.equal(canRegisterOnRecruitMenu('아르바이트', 'WORKER'), true);
});

test('canOpenRecruitMenuDetail: 페이지별 모듈로 정확히 위임', () => {
  const recruitRow = { id: 1, type: 'posting', name: 'A', authorUserId: 'u1' };
  const otherEmployer = { userName: 'B', authUserId: 'u2', role: 'EMPLOYER' };
  assert.equal(canOpenRecruitMenuDetail(recruitRow, otherEmployer, '구인').allowed, false);
  assert.equal(canOpenRecruitMenuDetail(recruitRow, otherEmployer, '일당').allowed, true);
});

test('recruitMenuRemainingHeadcountLabel: 잔여 계산 동일, 구직만 구직인원 라벨', () => {
  for (const t of ['구인', '일당', '아르바이트']) {
    assert.equal(
      recruitMenuRemainingHeadcountLabel({ recruitTotal: 3, recruitCurrent: 1 }, t),
      '모집인원 2명',
    );
  }
  assert.equal(
    recruitMenuRemainingHeadcountLabel({ recruitTotal: 3, recruitCurrent: 1 }, '구직'),
    '구직인원 2명',
  );
});
