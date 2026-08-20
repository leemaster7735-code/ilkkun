import assert from 'node:assert/strict';
import test from 'node:test';

import { mergeGuinPostingsList } from './mergeGuinPostingsList';
import type { GuinPostingRow } from './guinTypes';

function posting(partial: Record<string, unknown>): GuinPostingRow {
  return {
    id: '1',
    type: 'posting',
    name: '테스트상호',
    listingReceiptNo: 'R-1',
    image: 'https://example.com/a.jpg',
    matchSourcePage: '구인',
    page: '구인',
    status: '구인중',
    ...partial,
  } as GuinPostingRow;
}

test('mergeGuinPostingsList keeps just-registered local row when server GET is empty', () => {
  const prev = [
    posting({
      id: 'local-1',
      _guinLocalPending: true,
      _localUpdatedAt: Date.now(),
    }),
  ];
  const merged = mergeGuinPostingsList(prev, []);
  assert.equal(merged.some((r) => String(r.id) === 'local-1'), true);
});

test('mergeGuinPostingsList drops local pending once server has the same id', () => {
  const prev = [
    posting({
      id: 'srv-1',
      _guinLocalPending: true,
      _localUpdatedAt: Date.now(),
    }),
  ];
  const server = [posting({ id: 'srv-1', name: '서버상호' })];
  const merged = mergeGuinPostingsList(prev, server);
  assert.equal(merged.filter((r) => String(r.id) === 'srv-1').length, 1);
  assert.equal(String(merged[0].name), '서버상호');
});
