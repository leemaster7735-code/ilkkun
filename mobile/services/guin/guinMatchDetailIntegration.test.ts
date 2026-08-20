/**
 * 구인 매칭 상세·탭 등 분리 모듈 통합 흐름 검증
 * (브라우저 E2E 대신 서비스 레이어 조합으로 회귀 방지)
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyRecruitOriginSlotOnMatchComplete } from './guinSlots';
import {
  buildRecruitActiveMhCountIndex,
  guinMhOwnerRowId,
  guinMhPairRowIds,
  recruitMatchHistoryStableId,
  resolveGuinMhSyncPatchForRow,
  resolveRecruitMhApplicantSnapshot,
  resolveRecruitOriginListingSnapshot,
  sortRecruitMatchHistoryRowsForViewer,
  upsertRecruitMatchHistoryInList,
} from './guinMhRows';
import { recruitGuinCardDisplayState } from './guinListCardState';
import { buildGuinMatchDetailMapProps } from './guinMatchMap';
import { resolveGuinMatchViewerParticipantRole } from './matchDetail/guinMatchTabFacade';
import {
  buildGuinOwnerMatchDetailListingCard,
} from './matchDetail/guinMatchDetailFacade';
import {
  applyGuinMatchCancelOriginToItems,
  buildGuinMatchCancelPayload,
  markGuinMatchCancelledLocally,
} from './guinMatchCancel';
import {
  filterOutCancelledGuinMatchHistory,
  unmarkGuinMatchHistoryCancelled,
} from './guinCancelledMatchHistory';
import { prepareGuinMatchTabRows } from './guinMatchTabPrep';

const ORIGIN_ID = 'posting-9001';
const OWNER_UID = 'employer-1';
const APPLICANT_UID = 'worker-9';
const WORKPLACE = '서울특별시 강남구 테헨란로10';
const APPLICANT_ADDR = '경기도 성남시 분당구 판교로200';

function makeOriginPosting(): Record<string, unknown> {
  return {
    id: ORIGIN_ID,
    type: 'posting',
    status: '구인중',
    recruitTotal: 2,
    recruitCurrent: 0,
    recruitCompletedCount: 0,
    authorUserId: OWNER_UID,
    storeName: '테스트매장',
    recruitWorkRoad: WORKPLACE,
    listingReceiptNo: 'RC-9001',
  };
}

function makeApplicantMhRow(): Record<string, unknown> {
  const baseId = `mh_recruit_${ORIGIN_ID}_${APPLICANT_UID}`;
  return {
    id: baseId,
    isMatchHistory: true,
    type: 'posting',
    matchOriginId: ORIGIN_ID,
    matchSourcePage: '구인',
    matchRequesterUserId: APPLICANT_UID,
    matchRequesterName: '신청자A',
    matchRequesterSignupAddress: APPLICANT_ADDR,
    matchOriginAuthorUserId: OWNER_UID,
    matchOriginAuthorName: '테스트매장',
    mhViewerScoped: true,
    mhViewerRole: 'applicant',
    mhViewerUserId: APPLICANT_UID,
    status: '구인매칭진행',
    listingReceiptNo: 'RC-9001',
    matchedAt: Date.now(),
  };
}

test('통합 — 신규 MH 삽입 시 목록 카드가 매칭중으로 전환', () => {
  const origin = makeOriginPosting();
  const mh = makeApplicantMhRow();
  const pool = [origin, mh];
  const index = buildRecruitActiveMhCountIndex(pool);

  assert.equal(index.get(ORIGIN_ID), 1);
  const card = recruitGuinCardDisplayState(origin, pool, index, { mhPoolLoaded: true });
  assert.equal(card.status, '매칭중');
  assert.equal(card.isMatching, true);
});

test('통합 — 등록자·신청자 역할 구분(구인매칭 상세)', () => {
  const mh = makeApplicantMhRow();
  const ownerRow = {
    ...mh,
    id: guinMhOwnerRowId(String(mh.id)),
    mhViewerRole: 'registrant',
    mhViewerUserId: OWNER_UID,
  };
  const pool = [makeOriginPosting(), mh, ownerRow];

  const ownerView = resolveGuinMatchViewerParticipantRole(ownerRow, pool, {
    userName: '테스트매장',
    authUserId: OWNER_UID,
    userRole: 'EMPLOYER',
  });
  assert.deepEqual(ownerView, { isApplicant: false, isOwner: true });

  const applicantView = resolveGuinMatchViewerParticipantRole(mh, pool, {
    userName: '신청자A',
    authUserId: APPLICANT_UID,
    userRole: 'WORKER',
  });
  assert.deepEqual(applicantView, { isApplicant: true, isOwner: false });
});

test('통합 — MH upsert 시 쌍(base/__own) id 유지·스냅샷 보강', () => {
  const origin = makeOriginPosting();
  const mh = makeApplicantMhRow();
  const ownerId = guinMhOwnerRowId(String(mh.id));
  const pairIds = guinMhPairRowIds(String(mh.id));
  assert.ok(pairIds.includes(ownerId));

  const list = upsertRecruitMatchHistoryInList([origin], mh as never);
  assert.equal(list.some((r) => String((r as any).id) === String(mh.id)), true);

  const mirror = {
    ...mh,
    id: ownerId,
    mhViewerRole: 'registrant',
    mhViewerUserId: OWNER_UID,
    matchRequesterUserId: '',
  };
  const snap = resolveRecruitMhApplicantSnapshot(mirror, list);
  assert.equal((snap as any).matchRequesterUserId, APPLICANT_UID);
});

test('통합 — 신청자 ACK sync 가 등록자 __own 행에 handshake patch', () => {
  const mh = makeApplicantMhRow();
  const ownerRow = {
    ...mh,
    id: guinMhOwnerRowId(String(mh.id)),
    mhViewerRole: 'registrant',
    mhViewerUserId: OWNER_UID,
  };
  const ackAt = '2026-07-10T06:00:00.000Z';
  const patch = resolveGuinMhSyncPatchForRow(ownerRow, {
    matchHistory: {
      ...mh,
      matchApplicantAckAt: ackAt,
      status: '구인매칭진행',
    },
  });
  assert.ok(patch);
  assert.equal(patch!.matchApplicantAckAt, ackAt);
  assert.equal((patch as any).mhViewerRole, undefined);
});

test('통합 — 매칭완료 시 슬롯·상세 카드·지도 props', () => {
  const origin = makeOriginPosting();
  const mh = makeApplicantMhRow();
  const completedOrigin = applyRecruitOriginSlotOnMatchComplete(origin, {
    matchCompletedAt: '2026-07-10T07:00:00.000Z',
    reviewEligible: true,
  });
  assert.equal((completedOrigin as any).recruitCompletedCount, 1);

  const listingSnap = resolveRecruitOriginListingSnapshot(mh, origin);
  assert.equal((listingSnap as any).recruitWorkRoad, WORKPLACE);

  const ownerCard = buildGuinOwnerMatchDetailListingCard(mh, origin, {
    allItems: [origin, mh],
    matchFullyComplete: false,
  });
  assert.equal((ownerCard as any).name, '신청자A');
  assert.equal((ownerCard as any).type, 'seeker');

  const mapProps = buildGuinMatchDetailMapProps({
    mhRow: mh,
    originRow: origin,
    allItems: [origin, mh],
    isOwner: true,
    isApplicant: false,
    authUserId: OWNER_UID,
    applicantSignupAddress: APPLICANT_ADDR,
  });
  assert.equal(mapProps.workplaceAddress, WORKPLACE);
  assert.equal(mapProps.originAddress, APPLICANT_ADDR);
  assert.equal(mapProps.showMap, true);
  assert.equal(mapProps.routeLineHidden, false);
});

test('통합 — 신청 취소 시 로컬 MH 제거·stable id·탭 목록 복구', () => {
  const origin = makeOriginPosting();
  const mh = makeApplicantMhRow();
  const stableId = recruitMatchHistoryStableId(ORIGIN_ID, APPLICANT_UID, '신청자A');
  assert.equal(String(mh.id), stableId);

  const ownerRow = {
    ...mh,
    id: guinMhOwnerRowId(String(mh.id)),
    mhViewerRole: 'registrant',
    mhViewerUserId: OWNER_UID,
  };
  const payload = buildGuinMatchCancelPayload(mh, {
    userName: '신청자A',
    authUserId: APPLICANT_UID,
  });
  assert.equal(payload.mhStableId, stableId);
  assert.ok(payload.pairRowIds.includes(String(ownerRow.id)));

  const afterCancel = applyGuinMatchCancelOriginToItems(
    [origin, mh, ownerRow],
    payload,
    { ...origin, status: '구인중', recruitCurrent: 0, isMatching: false },
  );
  assert.equal(afterCancel.filter((r) => (r as any).isMatchHistory).length, 0);
  assert.equal((afterCancel.find((r) => String((r as any).id) === ORIGIN_ID) as any)?.status, '구인중');

  markGuinMatchCancelledLocally(mh, payload);
  assert.equal(filterOutCancelledGuinMatchHistory([mh]).length, 0);
  assert.equal(prepareGuinMatchTabRows([mh]).length, 0);

  const reapplyMh = {
    ...makeApplicantMhRow(),
    id: stableId,
    matchedAt: Date.now(),
  };
  unmarkGuinMatchHistoryCancelled(reapplyMh);
  const pool = upsertRecruitMatchHistoryInList([origin], reapplyMh as never);
  const tabRows = prepareGuinMatchTabRows(pool).filter((r) => (r as any).isMatchHistory);
  assert.equal(tabRows.length, 1);
  assert.equal(String(tabRows[0].id), stableId);
  assert.equal(String(tabRows[0].matchOriginId), ORIGIN_ID);
});

test('통합 — 다중 매칭: 동일 신청자·여러 원글 matchedAt 내림차순 정렬', () => {
  const originIds = ['posting-100', 'posting-200', 'posting-300'];
  const matchedAts = [1_000, 3_000, 2_000];
  const rows = originIds.map((oid, i) => ({
    ...makeApplicantMhRow(),
    id: `mh_recruit_${oid}_${APPLICANT_UID}`,
    matchOriginId: oid,
    matchedAt: matchedAts[i],
  }));

  const sorted = sortRecruitMatchHistoryRowsForViewer(rows);
  assert.deepEqual(
    sorted.map((r) => String((r as any).matchOriginId)),
    ['posting-200', 'posting-300', 'posting-100'],
  );

  const tabRows = prepareGuinMatchTabRows(rows);
  assert.deepEqual(
    tabRows.map((r) => String(r.matchOriginId)),
    ['posting-200', 'posting-300', 'posting-100'],
  );
});
