import test from 'node:test';
import assert from 'node:assert/strict';
import { filterDailyPublicListRows } from './dailyPublicListFilter.mjs';

test('filterDailyPublicListRows keeps 일당 listing', () => {
  const out = filterDailyPublicListRows([
    { id: '1', type: 'posting', page: '일당', payType: '일당' },
    { id: '2', type: 'posting', page: '아르바이트', employmentType: '아르바이트' },
  ]);
  assert.deepEqual(out.map((r) => r.id), ['1']);
});
