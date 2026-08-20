import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRecruitMenuRow } from './recruitMenuAssert.mjs';
import { GUIN_MENU_SPEC, GUJIK_MENU_SPEC } from './recruitMenuSpecs.mjs';

test('assertRecruitMenuRow accepts guin MH row in match table scope', () => {
  const mh = {
    id: 'mh_o1_u1',
    isMatchHistory: true,
    matchOriginId: 'o1',
    matchSourcePage: '구인',
    category: '구인',
    status: '확인중',
  };
  assert.doesNotThrow(() => assertRecruitMenuRow(mh, GUIN_MENU_SPEC, 'mh'));
});

test('assertRecruitMenuRow rejects guin API for gujik-sourced MH', () => {
  const mh = {
    id: 'mh_o2_u2',
    isMatchHistory: true,
    matchOriginId: 'o2',
    matchSourcePage: '구직',
    category: '구직',
  };
  assert.throws(
    () => assertRecruitMenuRow(mh, GUIN_MENU_SPEC, 'mh'),
    /MENU_SCOPE_MISMATCH/,
  );
});

test('assertRecruitMenuRow accepts guin origin in recruit scope', () => {
  const origin = {
    id: 'o1',
    isMatchHistory: false,
    page: '구인',
    matchSourcePage: '구인',
    type: 'posting',
  };
  assert.doesNotThrow(() => assertRecruitMenuRow(origin, GUIN_MENU_SPEC, 'origin'));
});

test('assertRecruitMenuRow rejects gujik origin on guin spec', () => {
  const origin = {
    id: 'o3',
    isMatchHistory: false,
    page: '구직',
    type: 'seeker',
  };
  assert.throws(
    () => assertRecruitMenuRow(origin, GUIN_MENU_SPEC, 'origin'),
    /MENU_SCOPE_MISMATCH/,
  );
});

test('assertRecruitMenuRow accepts gujik MH via matchSourcePage', () => {
  const mh = {
    id: 'mh_o4_u4',
    isMatchHistory: true,
    matchOriginId: 'o4',
    matchSourcePage: '구직',
  };
  assert.doesNotThrow(() => assertRecruitMenuRow(mh, GUJIK_MENU_SPEC, 'mh'));
});
