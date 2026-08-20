/**
 * 맛대맛 상호명 검색 — bbq ↔ 비비큐 별칭
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  expandMdmStoreQueryTokens,
  findBestMdmStoreHit,
  findExactMdmStoreHit,
  mdmStoreSearchHitToOrderTarget,
} from './matdaematStoreSearch.ts';

test('비비큐 검색 → bbq 오픈상점 매칭', () => {
  const tokens = expandMdmStoreQueryTokens('비비큐');
  assert.ok(tokens.has('bbq'), `expected bbq token, got ${[...tokens].join(',')}`);

  const hit = findExactMdmStoreHit('비비큐') ?? findBestMdmStoreHit('비비큐');
  assert.ok(hit, 'expected store hit for 비비큐');
  const name = hit.kind === 'store' ? hit.store.name : hit.item.storeName;
  assert.equal(name.toLowerCase(), 'bbq');

  const target = mdmStoreSearchHitToOrderTarget(hit);
  assert.equal(target.storeName.toLowerCase(), 'bbq');
  assert.equal(target.id, 'op6');
});

test('bbq 영문 상호 직접 검색', () => {
  const hit = findExactMdmStoreHit('bbq');
  assert.ok(hit);
  const target = mdmStoreSearchHitToOrderTarget(hit);
  assert.equal(target.id, 'op6');
});
