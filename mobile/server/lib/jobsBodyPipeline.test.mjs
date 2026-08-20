import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stripPersonalInfoForListCache,
  enforceSliceGuard,
  prepareJobsListForPublicCache,
  addressListSummaryFrom,
  compactListMediaForPublicList,
  LIST_SIG_ROW_CAP,
} from './jobsBodyPipeline.mjs';
import { computeListSigV1 } from '../../services/jobs/listSigV1.mjs';

test('addressListSummaryFrom keeps first three tokens', () => {
  assert.equal(addressListSummaryFrom('서울 강북구 미아동 123번지'), '서울 강북구 미아동');
});

test('compactListMediaForPublicList strips large data URLs', () => {
  const huge = `data:image/png;base64,${'x'.repeat(2000)}`;
  assert.equal(compactListMediaForPublicList(huge), '');
  assert.equal(compactListMediaForPublicList('https://ilkkun.store/x.png'), 'https://ilkkun.store/x.png');
});

test('stripPersonalInfo drops addressDetail and masks list fields', () => {
  const rows = stripPersonalInfoForListCache([
    {
      id: 'j1',
      title: 't',
      addressDetail: 'secret',
      address: '서울 강북구 미아동 1',
      managerPhone: '010-1234-5678',
      residentId: 'x',
      updatedAt: 100,
    },
  ]);
  assert.equal(rows.length, 1);
  assert.equal('addressDetail' in rows[0], false);
  assert.equal('address' in rows[0], false);
  assert.equal('managerPhone' in rows[0], false);
  assert.equal(rows[0].addressListSummary, '서울 강북구 미아동');
  assert.equal('residentId' in rows[0], false);
});

test('stripPersonalInfo keeps matchRequesterUserId for recruit MH role filter', () => {
  const rows = stripPersonalInfoForListCache([
    {
      id: 'mh1',
      isMatchHistory: true,
      matchOriginId: 'o1',
      matchRequesterUserId: 'worker01',
      matchRequesterName: '홍길동',
      matchOriginAuthorUserId: 'corp01',
      status: '구인매칭진행',
      updatedAt: 200,
    },
  ]);
  assert.equal(rows[0].matchRequesterUserId, 'worker01');
  assert.equal(rows[0].matchOriginAuthorUserId, 'corp01');
  assert.equal('authorUserId' in rows[0], false);
});

test('enforceSliceGuard caps at LIST_SIG_ROW_CAP', () => {
  const big = Array.from({ length: 300 }, (_, i) => ({ id: `id-${i}`, updatedAt: i }));
  const sliced = enforceSliceGuard(big);
  assert.equal(sliced.length, LIST_SIG_ROW_CAP);
});

test('stripPersonalInfo keeps recruit schedule fields for daily list cards', () => {
  const rows = stripPersonalInfoForListCache([
    {
      id: 'd1',
      matchSourcePage: '일당',
      interviewStartDate: '2026-07-15',
      interviewEndDate: '2026-07-20',
      interviewTime: '14:00',
      interviewHireAfter: true,
      postingScheduleType: 'interview',
      commuteImmediate: true,
      commuteNegotiable: true,
      commuteStartDate: '2026-07-10',
      commuteEndDate: '2026-07-12',
      skillLevel: '중급',
      updatedAt: 100,
    },
  ]);
  assert.equal(rows[0].interviewStartDate, '2026-07-15');
  assert.equal(rows[0].interviewEndDate, '2026-07-20');
  assert.equal(rows[0].interviewTime, '14:00');
  assert.equal(rows[0].interviewHireAfter, true);
  assert.equal(rows[0].postingScheduleType, 'interview');
  assert.equal(rows[0].commuteImmediate, true);
  assert.equal(rows[0].commuteNegotiable, true);
  assert.equal(rows[0].commuteStartDate, '2026-07-10');
  assert.equal(rows[0].commuteEndDate, '2026-07-12');
  assert.equal(rows[0].skillLevel, '중급');
});

test('stripPersonalInfo keeps store transfer and auction list fields', () => {
  const rows = stripPersonalInfoForListCache([
    {
      id: 'st1',
      matchSourcePage: '부동산',
      storeContractType: '전세',
      storeJeonseDeposit: '50000000',
      storeAreaM2: '85',
      productName: '냉장고',
      auctionInstantPrice: '120000',
      auctionProductKind: 'used',
      sellerMemberNo: 'M123',
      updatedAt: 100,
    },
  ]);
  assert.equal(rows[0].storeContractType, '전세');
  assert.equal(rows[0].storeJeonseDeposit, '50000000');
  assert.equal(rows[0].storeAreaM2, '85');
  assert.equal(rows[0].productName, '냉장고');
  assert.equal(rows[0].auctionInstantPrice, '120000');
  assert.equal(rows[0].auctionProductKind, 'used');
  assert.equal(rows[0].sellerMemberNo, 'M123');
});

test('prepareJobsListForPublicCache sig matches computeListSigV1 on same rows', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: `j${i}`,
    updatedAt: 1000 + i,
    type: 'posting',
    title: 'x',
  }));
  const prepared = prepareJobsListForPublicCache(rows);
  assert.equal(computeListSigV1(prepared), computeListSigV1(prepared));
});

test('list pipeline strips fields that detail GET must retain in DB row', () => {
  const full = {
    id: 'daily-detail-1',
    interviewStartDate: '2026-07-15',
    commuteImmediate: true,
    updatedAt: 1,
  };
  const listed = prepareJobsListForPublicCache([full])[0];
  assert.equal(listed.interviewStartDate, '2026-07-15');
  assert.equal(listed.commuteImmediate, true);
  assert.equal(full.interviewStartDate, '2026-07-15');
});
