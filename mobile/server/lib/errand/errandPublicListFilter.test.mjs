import assert from 'node:assert/strict';
import test from 'node:test';
import { filterErrandPublicListRows } from './errandPublicListFilter.mjs';

test('filterErrandPublicListRows: MH·매칭완료·구인 category 제외', () => {
  const rows = [
    { id: '1', category: '심부름', type: 'posting', status: '대기중' },
    { id: '2', category: '심부름', isMatchHistory: true, status: '대기중' },
    { id: '3', category: '심부름', type: 'posting', status: '매칭완료' },
    { id: '4', category: '구인', type: 'posting', status: '대기중' },
  ];
  const out = filterErrandPublicListRows(rows);
  assert.deepEqual(out.map((r) => r.id), ['1']);
});
