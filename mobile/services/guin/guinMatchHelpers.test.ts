import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildRecruitActiveMhCountIndex,
  dedupeRecruitMatchHistoryRows,
  guinMatchHistoryMergeKey,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
  resolveGuinMhSyncPatchForRow,
} from './guinMhRows';
import { recruitGuinCardDisplayState } from './guinListCardState';
import {
  resolveGuinMatchViewerParticipantRole,
  shouldShowRecruitMatchHistoryRow,
} from './guinMatchUi';

test('resolveGuinMatchViewerParticipantRole prefers scoped row role over global userRole', () => {
  const originId = '1783474854015';
  const applicantUid = 'user-a';
  const ownerUid = 'owner-z';
  const baseId = `mh_recruit_${originId}_${applicantUid}`;
  const ownerId = `${baseId}__own`;
  const applicantRow = {
    id: baseId,
    isMatchHistory: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: applicantUid,
    matchRequesterUserId: applicantUid,
    matchOriginAuthorUserId: ownerUid,
  };
  const ownerRow = {
    id: ownerId,
    isMatchHistory: true,
    mhViewerRole: 'registrant',
    mhViewerUserId: ownerUid,
    matchRequesterUserId: applicantUid,
    matchOriginAuthorUserId: ownerUid,
  };
  const workerViewer = { userName: '신청자', authUserId: applicantUid, userRole: 'WORKER' };
  const employerViewer = { userName: '등록자', authUserId: ownerUid, userRole: 'EMPLOYER' };

  assert.deepEqual(resolveGuinMatchViewerParticipantRole(applicantRow, [], workerViewer), {
    isApplicant: true,
    isOwner: false,
  });
  assert.deepEqual(resolveGuinMatchViewerParticipantRole(ownerRow, [], employerViewer), {
    isApplicant: false,
    isOwner: true,
  });
  assert.deepEqual(resolveGuinMatchViewerParticipantRole(ownerRow, [], workerViewer), {
    isApplicant: true,
    isOwner: false,
  });
  assert.deepEqual(resolveGuinMatchViewerParticipantRole(applicantRow, [], employerViewer), {
    isApplicant: false,
    isOwner: true,
  });
});

test('resolveGuinMhSyncPatchForRow keeps owner role when applicant ack sync arrives on __own row', () => {
  const originId = '1783474854015';
  const applicantUid = 'user-a';
  const ownerUid = 'owner-z';
  const baseId = `mh_recruit_${originId}_${applicantUid}`;
  const ownerId = `${baseId}__own`;
  const ownerRow = {
    id: ownerId,
    isMatchHistory: true,
    mhViewerRole: 'registrant',
    mhViewerUserId: ownerUid,
    matchOriginAuthorUserId: ownerUid,
    matchRequesterUserId: applicantUid,
  };
  const applicantAcked = {
    id: baseId,
    isMatchHistory: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: applicantUid,
    matchApplicantAckAt: '2026-07-09T12:00:00.000Z',
    status: '구인매칭진행',
  };
  const ownerViewer = { userName: '등록자', authUserId: ownerUid };

  const patch = resolveGuinMhSyncPatchForRow(ownerRow, { matchHistory: applicantAcked });
  assert.ok(patch);
  assert.equal(patch!.matchApplicantAckAt, applicantAcked.matchApplicantAckAt);
  assert.equal((patch as any).mhViewerRole, undefined);
  assert.equal((patch as any).id, undefined);

  const merged = { ...ownerRow, ...patch };
  assert.equal(isRecruitMatchHistoryOriginOwner(merged, [], ownerViewer), true);
  assert.equal(isRecruitMatchHistoryApplicant(merged, ownerViewer), false);
});

test('shows the recruit match row to the origin owner when the posting uses store/company name fields', () => {
  const mhRow = {
    isMatchHistory: true,
    matchOriginId: '100',
    matchOriginAuthorUserId: '',
    matchOriginAuthorName: '',
  };
  const origin = {
    id: '100',
    type: 'posting',
    authorUserId: 'owner-123',
    storeName: '테스트매점',
  };
  const viewer = { userName: '테스트매점', authUserId: 'owner-123' };

  assert.equal(isRecruitMatchHistoryOriginOwner(mhRow, [origin], viewer), true);
  assert.equal(shouldShowRecruitMatchHistoryRow(mhRow, [origin], viewer), true);
});

test('scoped applicant row is hidden from registrant mirror and legacy duplicate is deduped', () => {
  const originId = '1783474854015';
  const applicantUid = 'user-a';
  const ownerUid = 'owner-z';
  const baseId = `mh_recruit_${originId}_${applicantUid}`;
  const ownerId = `${baseId}__own`;
  const applicantRow = {
    id: baseId,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    matchOriginAuthorUserId: ownerUid,
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: applicantUid,
    status: '구인매칭진행',
  };
  const ownerRow = {
    id: ownerId,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    matchOriginAuthorUserId: ownerUid,
    mhViewerScoped: true,
    mhViewerRole: 'registrant',
    mhViewerUserId: ownerUid,
    status: '구인매칭진행',
  };
  const legacyDup = {
    id: 'legacy_mh_old',
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    matchOriginAuthorUserId: ownerUid,
    status: '구인매칭진행',
  };
  const applicantViewer = { userName: '신청자', authUserId: applicantUid };
  const ownerViewer = { userName: '등록자', authUserId: ownerUid };

  assert.equal(shouldShowRecruitMatchHistoryRow(applicantRow, [], applicantViewer), true);
  assert.equal(shouldShowRecruitMatchHistoryRow(ownerRow, [], applicantViewer), false);
  assert.equal(shouldShowRecruitMatchHistoryRow(ownerRow, [], ownerViewer), true);
  assert.equal(shouldShowRecruitMatchHistoryRow(applicantRow, [], ownerViewer), false);

  assert.equal(isRecruitMatchHistoryApplicant(applicantRow, applicantViewer), true);
  assert.equal(isRecruitMatchHistoryOriginOwner(applicantRow, [], applicantViewer), false);
  assert.equal(isRecruitMatchHistoryOriginOwner(ownerRow, [], ownerViewer), true);
  assert.equal(isRecruitMatchHistoryApplicant(ownerRow, [], ownerViewer), false);

  assert.equal(guinMatchHistoryMergeKey(applicantRow), `${originId}|u:${applicantUid}|app`);
  assert.equal(guinMatchHistoryMergeKey(ownerRow), `${originId}|u:${applicantUid}|own`);
  assert.equal(guinMatchHistoryMergeKey(legacyDup), `${originId}|u:${applicantUid}|app`);

  const deduped = dedupeRecruitMatchHistoryRows([legacyDup, applicantRow, ownerRow]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped.some((r) => r.id === baseId), true);
  assert.equal(deduped.some((r) => r.id === ownerId), true);
  assert.equal(deduped.some((r) => r.id === 'legacy_mh_old'), false);
});

test('mh pool loaded — stale recruitCurrent does not keep 매칭중 when MH count is 0', () => {
  const originId = '1001';
  const posting = {
    id: originId,
    type: 'posting',
    status: '매칭중',
    recruitCurrent: 1,
  };
  const indexZero = new Map<string, number>([[originId, 0]]);
  assert.equal(
    recruitGuinCardDisplayState(posting, [], indexZero, { mhPoolLoaded: true }).status,
    '구인중',
  );
  const indexEmpty = new Map<string, number>();
  assert.equal(
    recruitGuinCardDisplayState(posting, [], indexEmpty, { mhPoolLoaded: false }).status,
    '매칭중',
  );
  assert.equal(
    recruitGuinCardDisplayState(posting, [], indexEmpty, { mhPoolLoaded: true }).status,
    '매칭중',
  );
});

test('expired MH in pool — listing shows 구인중 when mhPoolLoaded', () => {
  const originId = '2001';
  const posting = {
    id: originId,
    type: 'posting',
    status: '매칭중',
    recruitCurrent: 1,
  };
  const expiredMh = {
    id: `mh_recruit_${originId}_user1`,
    isMatchHistory: true,
    matchOriginId: originId,
    status: '구인매칭진행',
    matchWindowExpiresAt: new Date(Date.now() - 60_000).toISOString(),
  };
  const pool = [posting, expiredMh];
  const index = buildRecruitActiveMhCountIndex(pool);
  assert.equal(index.get(originId), 0);
  assert.equal(
    recruitGuinCardDisplayState(posting, pool, index, { mhPoolLoaded: true }).status,
    '구인중',
  );
});
