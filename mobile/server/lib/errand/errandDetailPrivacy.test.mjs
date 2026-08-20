/**
 * 공개 상세(GET /api/errand/:id) 개인정보 마스킹 회귀 테스트.
 * 지도용 출발·도착 좌표/주소는 유지되어야 한다(라이더 판단 정보).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { maskErrandDetailForOutsider } from './errandDetailPrivacy.mjs';

const listing = {
  id: 'errand_1',
  category: '심부름',
  authorUserId: 'owner01',
  authorLoginId: 'owner01',
  matchRequesterUserId: 'rider01',
  phone: '010-1234-5678',
  email: 'owner@example.com',
  residentId: '900101-1234567',
  address: '서울시 어딘가 101동 1001호',
  errandDepartureDetail: '서울시 출발 상세',
  errandDepartureLat: 37.5,
  errandDepartureLng: 127.0,
  errandDestinationLat: 37.6,
  errandDestinationLng: 127.1,
};

test('비로그인·제3자 — 연락처·주민번호·개인주소 제거', () => {
  for (const viewer of ['', 'stranger01']) {
    const out = maskErrandDetailForOutsider(listing, viewer);
    assert.equal(out.phone, undefined);
    assert.equal(out.email, undefined);
    assert.equal(out.residentId, undefined);
    assert.equal(out.address, undefined);
    /** 지도·판단 정보는 유지 */
    assert.equal(out.errandDepartureDetail, '서울시 출발 상세');
    assert.equal(out.errandDepartureLat, 37.5);
    assert.equal(out.errandDestinationLng, 127.1);
  }
});

test('당사자(등록자·신청자) — 원본 그대로', () => {
  for (const viewer of ['owner01', 'rider01']) {
    const out = maskErrandDetailForOutsider(listing, viewer);
    assert.equal(out.phone, '010-1234-5678');
    assert.equal(out.residentId, '900101-1234567');
  }
});

test('심부름이 아닌 행은 건드리지 않는다', () => {
  const guin = { id: 'g1', category: '구인', phone: '010-0000-0000' };
  assert.equal(maskErrandDetailForOutsider(guin, 'stranger01').phone, '010-0000-0000');
});

test('원본 객체를 변형하지 않는다', () => {
  const copy = { ...listing };
  maskErrandDetailForOutsider(copy, 'stranger01');
  assert.equal(copy.phone, '010-1234-5678');
});
