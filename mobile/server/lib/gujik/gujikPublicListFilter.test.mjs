import test from 'node:test';
import assert from 'node:assert/strict';
import { filterGujikPublicListRows } from './gujikPublicListFilter.mjs';

test('filterGujikPublicListRows keeps 구직 seeker', () => {
  const out = filterGujikPublicListRows([
    { id: '1', type: 'seeker', page: '구직' },
    { id: '2', type: 'posting', page: '구인' },
    { id: '3', isMatchHistory: true, page: '구직' },
  ]);
  assert.deepEqual(out.map((r) => r.id), ['1']);
});
