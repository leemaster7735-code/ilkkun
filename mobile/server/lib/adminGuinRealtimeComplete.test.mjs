import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findCompletedMhsForOrigin,
  mapGuinRealtimeCompleteAdminRow,
  guinOriginRegistrantDisplayName,
  resolveCompletedMhApplicantLoginId,
  buildGuinRealtimeCompletePostings,
} from './adminGuinRealtimeComplete.mjs';
import { mapJobToAdminLiveRow } from './adminMonitoring.mjs';
import { RECRUIT_DB_STATUS } from './recruitUiCanonical.mjs';

test('guinOriginRegistrantDisplayName prefers trade/store over login name', () => {
  assert.equal(
    guinOriginRegistrantDisplayName({ name: 'user1', tradeName: '일꾼카페' }),
    '일꾼카페',
  );
});

test('findCompletedMhsForOrigin returns 구인확정 MH rows', () => {
  const list = [
    { id: 'o1', isMatchHistory: false },
    {
      id: 'mh1',
      isMatchHistory: true,
      matchOriginId: 'o1',
      status: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
      matchCompletedAt: '2026-05-01T10:00:00.000Z',
      matchRequesterName: '신청자A',
    },
    {
      id: 'mh2',
      isMatchHistory: true,
      matchOriginId: 'o1',
      status: '구인매칭진행',
      matchRequesterName: '진행중',
    },
  ];
  const mhs = findCompletedMhsForOrigin(list, 'o1');
  assert.equal(mhs.length, 1);
  assert.equal(mhs[0].id, 'mh1');
});

test('findCompletedMhsForOrigin prefers applicant base row over __own mirror', () => {
  const list = [
    {
      id: 'mh_base__own',
      isMatchHistory: true,
      matchOriginId: 'o1',
      status: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
      matchRequesterName: 'mirror',
      matchRequesterRole: 'Employer',
    },
    {
      id: 'mh_base',
      isMatchHistory: true,
      matchOriginId: 'o1',
      status: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
      matchRequesterName: '신청자B',
      matchRequesterRole: 'Worker',
    },
  ];
  const mhs = findCompletedMhsForOrigin(list, 'o1');
  assert.equal(mhs.length, 1);
  assert.equal(mhs[0].id, 'mh_base');
});

test('mapGuinRealtimeCompleteAdminRow uses live-matching SSOT for roles and target', () => {
  const origin = {
    id: 'o1',
    name: 'loginName',
    tradeName: '등록기업',
    authorAccountType: 'corporate',
    type: 'posting',
    matchSourcePage: '구인',
    authorUserId: 'owner-login',
  };
  const mh = {
    id: 'mh1',
    isMatchHistory: true,
    matchOriginId: 'o1',
    status: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
    matchCompletedAt: '2026-05-02T12:00:00.000Z',
    matchRequesterName: '신청자홍',
    matchRequesterUserId: 'u-applicant',
    matchRequesterRole: 'Worker',
  };
  const row = mapGuinRealtimeCompleteAdminRow(origin, mh, {
    mapJobToAdminLiveRow,
  });
  assert.equal(row.name, '등록기업');
  assert.equal(row.role, 'Employer');
  assert.equal(row.target?.name, '신청자홍');
  assert.equal(row.target?.role, 'Worker');
  assert.equal(row.authorLoginId, 'owner-login');
  assert.equal(row.applicantLoginId, 'u-applicant');
  assert.equal(row.id, 'o1::mh1');
});

test('resolveCompletedMhApplicantLoginId excludes origin owner mistaken as requester', () => {
  const origin = { authorUserId: 'owner-login' };
  const mh = {
    id: 'mh1',
    matchRequesterUserId: 'owner-login',
    matchRequesterName: '잘못된이름',
    mhViewerRole: 'applicant',
    mhViewerUserId: 'real-applicant',
    matchRequesterRole: 'Worker',
  };
  assert.equal(resolveCompletedMhApplicantLoginId(mh, origin), 'real-applicant');
});

test('buildGuinRealtimeCompletePostings includes finalized MH while origin still live', () => {
  const list = [
    {
      id: 'o1',
      isMatchHistory: false,
      matchSourcePage: '구인',
      type: 'posting',
      authorUserId: 'owner-login',
      tradeName: '등록기업',
      recruitTotal: 3,
      recruitCompletedCount: 1,
      recruitCurrent: 2,
    },
    {
      id: 'mh1',
      isMatchHistory: true,
      matchOriginId: 'o1',
      status: RECRUIT_DB_STATUS.GUIN_CONFIRMED,
      matchCompletedAt: '2026-05-02T12:00:00.000Z',
      matchRequesterName: '신청자홍',
      matchRequesterUserId: 'u-applicant',
      matchRequesterRole: 'Worker',
    },
  ];
  const postings = buildGuinRealtimeCompletePostings(list, [], {
    mapJobToAdminLiveRow,
  });
  assert.equal(postings.length, 1);
  assert.equal(postings[0].id, 'o1::mh1');
  assert.equal(postings[0].target?.name, '신청자홍');
  assert.equal(postings[0].applicantLoginId, 'u-applicant');
});
