import test from 'node:test';
import assert from 'node:assert/strict';
import { filterGuinPublicListRows } from './guinPublicListFilter.mjs';

test('filterGuinPublicListRows keeps 구인 posting', () => {
  const rows = [
    { id: '1', type: 'posting', page: '구인', name: '상호' },
    { id: '2', type: 'posting', page: '일당', name: '일당글' },
    { id: '3', type: 'seeker', page: '구인', name: '구직형' },
    { id: '4', isMatchHistory: true, page: '구인', matchOriginId: '1' },
  ];
  const out = filterGuinPublicListRows(rows, 'posting');
  assert.deepEqual(out.map((r) => r.id), ['1']);
});

test('filterGuinPublicListRows seekers only', () => {
  const rows = [
    { id: '1', type: 'posting', page: '구인' },
    { id: '2', type: 'seeker', page: '구인' },
  ];
  const out = filterGuinPublicListRows(rows, 'seeker');
  assert.deepEqual(out.map((r) => r.id), ['2']);
});

test('filterGuinPublicListRows hides 매칭완료 and alba pay', () => {
  const rows = [
    { id: '1', type: 'posting', page: '구인', status: '매칭완료' },
    { id: '2', type: 'posting', page: '구인', payType: '시급' },
    { id: '3', type: 'posting', page: '구인', status: '구인중' },
  ];
  const out = filterGuinPublicListRows(rows, 'posting');
  assert.deepEqual(out.map((r) => r.id), ['3']);
});
