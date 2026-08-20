import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPoolConnectionString, isPgTransientConnectionError } from './dbUtils.mjs';

test('isPgTransientConnectionError detects idle disconnect messages', () => {
  assert.equal(isPgTransientConnectionError(new Error('Connection terminated unexpectedly')), true);
  assert.equal(isPgTransientConnectionError(Object.assign(new Error('reset'), { code: 'ECONNRESET' })), true);
  assert.equal(isPgTransientConnectionError(Object.assign(new Error('shutdown'), { code: '57P01' })), true);
});

test('isPgTransientConnectionError ignores statement timeout', () => {
  assert.equal(
    isPgTransientConnectionError(Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' })),
    false,
  );
});

test('buildPoolConnectionString appends statement_timeout option', () => {
  const out = buildPoolConnectionString('postgresql://u:p@127.0.0.1:5432/ilkkun');
  assert.match(decodeURIComponent(out), /statement_timeout=25000/);
});
