import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildRecruitActiveMhCountIndex,
  dedupeRecruitMatchHistoryRows,
  guinMatchHistoryMergeKey,
  guinMhPairRowIds,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryOriginOwner,
  resolveRecruitMhApplicantSnapshot,
} from './guinMhRows';

test('guinMhPairRowIds — base 와 __own 쌍', () => {
  const base = 'mh_recruit_1_user-a';
  assert.deepEqual(guinMhPairRowIds(base), [base, `${base}__own`]);
});

test('resolveRecruitMhApplicantSnapshot — null row 는 빈 객체', () => {
  assert.deepEqual(resolveRecruitMhApplicantSnapshot(null), {});
});

test('guinMatchHistoryMergeKey — scoped applicant/owner 구분', () => {
  const originId = '1783474854015';
  const applicantUid = 'user-a';
  const baseId = `mh_recruit_${originId}_${applicantUid}`;
  const ownerId = `${baseId}__own`;
  const applicantRow = {
    id: baseId,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    mhViewerRole: 'applicant',
  };
  const ownerRow = {
    id: ownerId,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    mhViewerRole: 'registrant',
  };
  assert.equal(guinMatchHistoryMergeKey(applicantRow), `${originId}|u:${applicantUid}|app`);
  assert.equal(guinMatchHistoryMergeKey(ownerRow), `${originId}|u:${applicantUid}|own`);
});

test('dedupeRecruitMatchHistoryRows — 동일 키는 scoped 행 우선', () => {
  const originId = '1783474854015';
  const applicantUid = 'user-a';
  const baseId = `mh_recruit_${originId}_${applicantUid}`;
  const legacyDup = {
    id: 'legacy_mh_old',
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    status: '구인매칭진행',
  };
  const applicantRow = {
    id: baseId,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    matchRequesterUserId: applicantUid,
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    status: '구인매칭진행',
  };
  const deduped = dedupeRecruitMatchHistoryRows([legacyDup, applicantRow]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, baseId);
});

test('isRecruitMatchHistoryOriginOwner — storeName 등록자 매칭', () => {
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
    storeName: '테스트 상점',
  };
  const viewer = { userName: '테스트 상점', authUserId: 'owner-123' };
  assert.equal(isRecruitMatchHistoryOriginOwner(mhRow, [origin], viewer), true);
});

test('expired MH — active index 0', () => {
  const originId = '2001';
  const posting = { id: originId, type: 'posting', status: '매칭중', recruitCurrent: 1 };
  const expiredMh = {
    id: `mh_recruit_${originId}_user1`,
    isMatchHistory: true,
    matchOriginId: originId,
    matchSourcePage: '구인',
    status: '구인매칭진행',
    matchWindowExpiresAt: new Date(Date.now() - 60_000).toISOString(),
  };
  const index = buildRecruitActiveMhCountIndex([posting, expiredMh]);
  assert.equal(index.get(originId), 0);
});
