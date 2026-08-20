import assert from 'node:assert/strict';
import test from 'node:test';

import { recruitGuinCardDisplayState } from '../guin/guinListCardState';
import { buildRecruitActiveMhCountIndex } from './guinMhRows';

test('recruitGuinCardDisplayState — mh pool loaded 시 stale recruitCurrent 무시', () => {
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
});

test('recruitGuinCardDisplayState — 만료 MH만 있으면 구인중', () => {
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
    matchSourcePage: '구인',
    status: '구인매칭진행',
    matchWindowExpiresAt: new Date(Date.now() - 60_000).toISOString(),
  };
  const pool = [posting, expiredMh];
  const index = buildRecruitActiveMhCountIndex(pool);
  assert.equal(
    recruitGuinCardDisplayState(posting, pool, index, { mhPoolLoaded: true }).status,
    '구인중',
  );
});
