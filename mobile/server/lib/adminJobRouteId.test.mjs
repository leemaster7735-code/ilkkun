import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAdminJobRouteId,
  resolveAdminJobDeleteIds,
  resolveAdminJobDeleteIdsAsync,
  resolveAdminJobPatchTargetId,
} from './adminJobRouteId.mjs';

test('parseAdminJobRouteId composite', () => {
  const p = parseAdminJobRouteId('100::200');
  assert.equal(p.originId, '100');
  assert.equal(p.mhId, '200');
  assert.deepEqual(p.allIds, ['100', '200']);
});

test('resolveAdminJobDeleteIds composite deletes both', () => {
  const list = [
    { id: 100, isMatchHistory: false },
    { id: 200, isMatchHistory: true, matchOriginId: 100 },
  ];
  const ids = resolveAdminJobDeleteIds(list, '100::200');
  assert.deepEqual(ids.sort(), ['100', '200']);
});

test('resolveAdminJobPatchTargetId prefers origin', () => {
  const list = [
    { id: 100, isMatchHistory: false },
    { id: 200, isMatchHistory: true, matchOriginId: 100 },
  ];
  assert.equal(resolveAdminJobPatchTargetId(list, '100::200'), '100');
});

test('resolveAdminJobDeleteIdsAsync cascades MH without full list scan', async () => {
  const linked = async (originId) => {
    assert.equal(originId, '100');
    return ['200', '201'];
  };
  const ids = await resolveAdminJobDeleteIdsAsync(linked, '100');
  assert.deepEqual(ids.sort(), ['100', '200', '201']);
});

test('resolveAdminJobDeleteIdsAsync composite skips origin cascade', async () => {
  const linked = async () => {
    throw new Error('should not scan MH for composite delete');
  };
  const ids = await resolveAdminJobDeleteIdsAsync(linked, '100::200');
  assert.deepEqual(ids.sort(), ['100', '200']);
});
