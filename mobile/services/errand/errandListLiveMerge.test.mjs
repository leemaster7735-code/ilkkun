/**
 * 심부름 목록 병합 — 등록 직후 서버 GET 지연 시 prev 원글 유지
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeErrandListOriginsWithMatchHistories } from './errandListLiveMerge.ts';

test('merge keeps prev-only origin until server list includes it', () => {
  const prev = [
    {
      id: 'new-1',
      category: '심부름',
      type: 'posting',
      name: '테스트',
      status: '대기중',
      _localUpdatedAt: Date.now(),
    },
    { id: 'old-1', category: '심부름', type: 'posting', name: '기존', status: '대기중' },
  ];
  const serverOrigins = [
    { id: 'old-1', category: '심부름', type: 'posting', name: '기존', status: '대기중' },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, prev, []);
  const ids = merged.map((r) => String(r.id));
  assert.ok(ids.includes('new-1'), 'prev-only registration row must survive reload merge');
  assert.ok(ids.includes('old-1'));
});

test('merge drops prev-only origin once server returns same id', () => {
  const prev = [
    {
      id: 'new-1',
      category: '심부름',
      type: 'posting',
      name: '로컬',
      status: '대기중',
      _localUpdatedAt: Date.now(),
    },
  ];
  const serverOrigins = [
    { id: 'new-1', category: '심부름', type: 'posting', name: '서버', status: '대기중' },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, prev, []);
  assert.equal(merged.filter((r) => String(r.id) === 'new-1').length, 1);
  assert.equal(String(merged.find((r) => String(r.id) === 'new-1')?.name), '서버');
});


test('merge trusts server errandApplyCount when MH pool is empty', () => {
  const serverOrigins = [
    {
      id: 'o1',
      category: '심부름',
      type: 'posting',
      status: '매칭중',
      errandApplyCount: 1,
    },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, [], []);
  const row = merged.find((r) => String(r.id) === 'o1');
  assert.equal(String(row?.status), '매칭중');
  assert.equal(Number(row?.errandApplyCount), 1);
});

test('merge syncs origin to 매칭중 when MH pool has pending applicant', () => {
  const serverOrigins = [
    { id: 'o1', category: '심부름', type: 'posting', status: '대기중', errandApplyCount: 0 },
  ];
  const mhPool = [
    {
      id: 'mh1',
      isMatchHistory: true,
      category: '심부름',
      matchOriginId: 'o1',
      status: '확정대기',
    },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, [], mhPool);
  const row = merged.find((r) => String(r.id) === 'o1' && !r.isMatchHistory);
  assert.equal(String(row?.status), '매칭중');
  assert.equal(Number(row?.errandApplyCount), 1);
});

test('merge keeps local address when server row is sparse after register', () => {
  const prev = [
    {
      id: 'new-2',
      category: '심부름',
      type: 'posting',
      name: '테스트',
      status: '대기중',
      errandDepartureRoad: '서울특별시 강남구',
      errandDestinationRoad: '서울특별시 서초구',
      _localUpdatedAt: Date.now(),
    },
  ];
  const serverOrigins = [
    { id: 'new-2', category: '심부름', type: 'posting', name: '테스트', status: '대기중' },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, prev, []);
  const row = merged.find((r) => String(r.id) === 'new-2');
  assert.equal(String(row?.errandDepartureRoad), '서울특별시 강남구');
  assert.equal(String(row?.errandDestinationRoad), '서울특별시 서초구');
});
