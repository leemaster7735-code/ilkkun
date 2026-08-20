import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAlbaPublicListRows } from './albaPublicListFilter.mjs';

test('filterAlbaPublicListRows keeps 아르바이트 listing', () => {
  const out = filterAlbaPublicListRows([
    { id: '1', type: 'posting', page: '아르바이트', employmentType: '아르바이트' },
    { id: '2', type: 'posting', page: '일당', payType: '일당' },
  ]);
  assert.deepEqual(out.map((r) => r.id), ['1']);
});
