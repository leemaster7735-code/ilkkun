import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCountdownMmSs, remainSecUntil } from './domSecondClock';

test('formatCountdownMmSs — 초만 숫자 표기', () => {
  assert.equal(formatCountdownMmSs(0), '00:00');
  assert.equal(formatCountdownMmSs(9), '00:09');
  assert.equal(formatCountdownMmSs(61), '01:01');
  assert.equal(formatCountdownMmSs(30 * 60), '30:00');
  assert.equal(formatCountdownMmSs(-3), '00:00');
});

test('remainSecUntil — 만료 시각 기준 잔여 초', () => {
  assert.equal(remainSecUntil(10_000, 10_000), 0);
  assert.equal(remainSecUntil(11_500, 10_000), 1);
  assert.equal(remainSecUntil(0, 10_000), 0);
});
