import assert from 'node:assert/strict';
import test from 'node:test';

import { shouldShowRecruitMatchHistoryRow } from './guinMatchUi';

test('shouldShowRecruitMatchHistoryRow — owner sees scoped applicant row via origin author id', () => {
  const mh = {
    id: 'mh_origin_worker',
    isMatchHistory: true,
    matchOriginId: 'origin-1',
    matchSourcePage: '구인',
    type: 'posting',
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: 'worker-a',
    matchRequesterUserId: 'worker-a',
    matchOriginAuthorUserId: 'employer-b',
  };
  const ok = shouldShowRecruitMatchHistoryRow(mh, [], {
    userName: '등록자',
    authUserId: 'employer-b',
    userRole: 'employer',
  });
  assert.equal(ok, true);
});

test('shouldShowRecruitMatchHistoryRow — owner sees __own scoped row', () => {
  const mh = {
    id: 'mh_origin_worker__own',
    isMatchHistory: true,
    matchOriginId: 'origin-1',
    matchSourcePage: '구인',
    type: 'posting',
    mhViewerScoped: true,
    mhViewerRole: 'registrant',
    mhViewerUserId: 'employer-b',
    matchRequesterUserId: 'worker-a',
    matchOriginAuthorUserId: 'employer-b',
  };
  const ok = shouldShowRecruitMatchHistoryRow(mh, [], {
    userName: '등록자',
    authUserId: 'employer-b',
    userRole: 'employer',
  });
  assert.equal(ok, true);
});

test('shouldShowRecruitMatchHistoryRow — unrelated viewer is hidden', () => {
  const mh = {
    id: 'mh_origin_worker',
    isMatchHistory: true,
    matchOriginId: 'origin-1',
    matchSourcePage: '구인',
    type: 'posting',
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: 'worker-a',
    matchRequesterUserId: 'worker-a',
    matchOriginAuthorUserId: 'employer-b',
  };
  const ok = shouldShowRecruitMatchHistoryRow(mh, [], {
    userName: '다른사람',
    authUserId: 'stranger',
    userRole: 'worker',
  });
  assert.equal(ok, false);
});
