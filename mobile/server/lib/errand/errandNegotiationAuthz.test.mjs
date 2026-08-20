/**
 * 심부름 협상 PATCH 권한 회귀 테스트.
 *
 * 막으려는 것:
 *  - 매칭내역(MH) 행이면 로그인만 해도 누구나 status·금액을 바꾸던 문제
 *  - 요청 body 에 자기 loginId 를 `matchRequesterUserId` 로 넣으면 남의 원글을
 *    「매칭중」/「매칭완료」로 바꿀 수 있던 문제
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isErrandNegotiationParticipant,
  isErrandNegotiationOnlyPatch,
  isSelfDeclaredApplicantOriginPatch,
} from '../jobUtils.mjs';

const OWNER = 'owner01';
const APPLICANT = 'rider01';
const STRANGER = 'attacker01';

const mhRow = {
  id: 'mh_1',
  isMatchHistory: true,
  category: '심부름',
  matchOriginId: 'errand_1',
  authorUserId: OWNER,
  authorLoginId: OWNER,
  matchOriginAuthorUserId: OWNER,
  matchRequesterUserId: APPLICANT,
  matchRequesterLoginId: APPLICANT,
};

const originRow = {
  id: 'errand_1',
  category: '심부름',
  authorUserId: OWNER,
  authorLoginId: OWNER,
  status: '대기중',
};

test('MH 행 — 등록자·신청자만 당사자', () => {
  assert.equal(isErrandNegotiationParticipant(mhRow, OWNER), true);
  assert.equal(isErrandNegotiationParticipant(mhRow, APPLICANT), true);
  assert.equal(isErrandNegotiationParticipant(mhRow, STRANGER), false);
});

test('body 로 신청자를 선언해도 당사자가 되지 않는다', () => {
  assert.equal(
    isErrandNegotiationParticipant(
      { ...mhRow, matchRequesterUserId: APPLICANT },
      STRANGER,
    ),
    false,
  );
  assert.equal(isErrandNegotiationParticipant(originRow, STRANGER), false);
});

test('원글 — 신청 표시 PATCH 는 본인 선언 + 좁은 키만 통과', () => {
  const applyPatch = {
    status: '매칭중',
    isMatching: false,
    errandStatus: 'open',
    errandApplyCount: 1,
    recruitCurrent: 1,
    errandDeadlineAt: 0,
    errandMatchRequestedAt: 0,
    matchRequesterUserId: APPLICANT,
    matchRequesterName: '홍길동',
  };
  assert.equal(isErrandNegotiationOnlyPatch(applyPatch, originRow), true);
  assert.equal(isSelfDeclaredApplicantOriginPatch(originRow, APPLICANT, applyPatch), true);
  /** 남의 id 를 신청자로 넣는 경우 */
  assert.equal(isSelfDeclaredApplicantOriginPatch(originRow, STRANGER, applyPatch), false);
});

test('원글 — 금액·완료 상태는 신청 표시 경로로 못 바꾼다', () => {
  const forbidden = [
    { matchRequesterUserId: APPLICANT, status: '매칭완료' },
    { matchRequesterUserId: APPLICANT, errandCurrentOfferDigits: '99000' },
    { matchRequesterUserId: APPLICANT, payAmount: '1' },
    { matchRequesterUserId: APPLICANT, errandApplyPointHoldAmount: 0 },
    { matchRequesterUserId: APPLICANT, errandStatus: 'completed' },
  ];
  for (const body of forbidden) {
    assert.equal(
      isSelfDeclaredApplicantOriginPatch(originRow, APPLICANT, body),
      false,
      JSON.stringify(body),
    );
  }
});

test('MH 행에는 신청 표시 경로가 열리지 않는다', () => {
  assert.equal(
    isSelfDeclaredApplicantOriginPatch(mhRow, APPLICANT, {
      matchRequesterUserId: APPLICANT,
      status: '매칭중',
    }),
    false,
  );
});
