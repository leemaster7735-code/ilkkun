/**
 * 025 MH 정규화 컬럼 투영 — 단위 스모크 (node --test)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { projectErrandMatchColumns } from './errandMatchGeoColumns.mjs';

test('projectErrandMatchColumns: origin + requester + geo', () => {
  const g = projectErrandMatchColumns({
    matchOriginId: 'job_origin_1',
    matchRequesterLoginId: 'RunnerA',
    authorLoginId: 'PosterB',
    status: '매칭중',
    errandStatus: 'open',
    errandDepartureLat: 37.5,
    errandDepartureLng: 127.0,
    hideFromMatchList: false,
  });
  assert.equal(g.originId, 'job_origin_1');
  assert.equal(g.requesterLoginId, 'runnera');
  assert.equal(g.posterLoginId, 'posterb');
  assert.equal(g.statusEnum, '매칭중');
  assert.equal(g.depLat, 37.5);
  assert.equal(g.hideFromMatchList, false);
});

test('projectErrandMatchColumns: matchRequesterUserId 우선(loginId=등록자여도)', () => {
  const g = projectErrandMatchColumns({
    matchOriginId: 'o1',
    isMatchHistory: true,
    loginId: 'PosterOwner',
    matchRequesterUserId: 'ApplicantX',
  });
  assert.equal(g.requesterLoginId, 'applicantx');
});

test('projectErrandMatchColumns: matchRequesterLoginId 없으면 requester 비움(loginId 폴백 금지)', () => {
  const g = projectErrandMatchColumns({
    matchOriginId: 'o1',
    isMatchHistory: true,
    loginId: 'PosterOwner',
  });
  assert.equal(g.requesterLoginId, null);
});
