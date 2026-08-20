import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFanout, redisKeysForScopes } from './jobsCacheInvalidator.mjs';

test('resolveFanout recruit CUD includes guin_match _full', () => {
  const scopes = resolveFanout({ type: 'posting', page: '구인', category: '요식업' }, 'CUD');
  const keys = scopes.map((s) => `${s.menuKey}:${s.wantType}`);
  assert.ok(keys.includes('guin:posting'));
  assert.ok(keys.includes('guin_match:_full'));
  assert.equal(keys.filter((k) => k === 'guin:posting').length, 1);
});

test('resolveFanout store only affects its own scope', () => {
  const scopes = resolveFanout({ type: 'posting', category: '부동산' }, 'CUD');
  const keys = scopes.map((s) => `${s.menuKey}:${s.wantType}`);
  assert.ok(keys.includes('store:posting'));
  assert.ok(keys.includes('store_match:_full'));
  assert.ok(!keys.includes('guin:posting'));
  assert.ok(!keys.includes('gujik:seeker'));
});

test('resolveFanout alba uses _full list cache and recruit/search pair', () => {
  const scopes = resolveFanout({ type: 'posting', category: '아르바이트' }, 'CUD');
  const keys = scopes.map((s) => `${s.menuKey}:${s.wantType}`);
  assert.ok(keys.includes('alba:_full'));
  assert.ok(!keys.includes('alba:posting'));
  assert.ok(keys.includes('recruit:posting'));
  assert.ok(keys.includes('search:seeker'));
});

test('resolveFanout daily seeker uses _full list cache', () => {
  const scopes = resolveFanout({ type: 'seeker', page: '일당', payType: '희망일당' }, 'CUD');
  const keys = scopes.map((s) => `${s.menuKey}:${s.wantType}`);
  assert.ok(keys.includes('daily:_full'));
  assert.ok(!keys.includes('daily:seeker'));
});

test('redisKeysForScopes pairs sig and body', () => {
  const redisKeys = redisKeysForScopes([{ menuKey: 'recruit', wantType: 'posting' }]);
  assert.equal(redisKeys.length, 2);
  assert.ok(redisKeys.includes('jobs:list:sig:recruit:posting'));
  assert.ok(redisKeys.includes('jobs:list:body:recruit:posting'));
});

test('resolveFanout MATCH conservative', () => {
  const scopes = resolveFanout({ type: 'posting', page: '구인' }, 'MATCH');
  const keys = scopes.map((s) => `${s.menuKey}:${s.wantType}`);
  assert.ok(keys.includes('guin_match:_full'));
  assert.ok(keys.includes('guin:posting'));
  assert.ok(keys.includes('gujik:seeker'));
});
