import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGuinMatchCancelledPush,
  buildGuinMatchRequestedPush,
  resolveGuinMatchCancelRecipient,
} from './guinMatchPush.mjs';

test('구인매칭 신청은 등록자에게만 발송한다', () => {
  const command = buildGuinMatchRequestedPush({
    ownerLoginId: 'Owner',
    applicantLoginId: 'Applicant',
    originId: 'origin-1',
    matchHistoryId: 'match-1',
  });

  assert.deepEqual(command?.loginIds, ['owner']);
  assert.equal(command?.payload.data.kind, 'guin_match_requested');
  assert.equal(command?.payload.data.target, 'guinMatch');
});

test('본인 글 신청이면 구인매칭 신청 푸시를 만들지 않는다', () => {
  assert.equal(
    buildGuinMatchRequestedPush({
      ownerLoginId: 'same-user',
      applicantLoginId: 'SAME-USER',
    }),
    null,
  );
});

test('등록자가 취소하면 신청자만 수신한다', () => {
  assert.equal(
    resolveGuinMatchCancelRecipient({
      cancelledByLoginId: 'owner',
      ownerLoginId: 'OWNER',
      applicantLoginId: 'applicant',
    }),
    'applicant',
  );
});

test('등록자의 레거시 로그인 ID로 취소해도 신청자만 수신한다', () => {
  assert.equal(
    resolveGuinMatchCancelRecipient({
      cancelledByLoginId: 'owner-legacy',
      ownerLoginId: 'owner',
      ownerLoginIds: ['owner-legacy'],
      applicantLoginId: 'applicant',
    }),
    'applicant',
  );
});

test('신청자가 취소하면 등록자만 수신한다', () => {
  const command = buildGuinMatchCancelledPush({
    cancelledByLoginId: 'applicant',
    ownerLoginId: 'owner',
    applicantLoginId: 'APPLICANT',
    originId: 'origin-2',
    matchHistoryId: 'match-2',
  });

  assert.deepEqual(command?.loginIds, ['owner']);
  assert.equal(command?.payload.data.kind, 'guin_match_cancelled');
});

test('매칭 당사자가 아닌 사용자의 취소 푸시는 만들지 않는다', () => {
  assert.equal(
    buildGuinMatchCancelledPush({
      cancelledByLoginId: 'other',
      ownerLoginId: 'owner',
      applicantLoginId: 'applicant',
    }),
    null,
  );
});
