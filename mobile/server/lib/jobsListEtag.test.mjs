import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatListEtag,
  normalizeEtagToken,
  listSigMatchesCondition,
  parseListConditionals,
} from './jobsListEtag.mjs';

test('formatListEtag quotes listSigV1', () => {
  assert.equal(formatListEtag('abc123'), '"abc123"');
});

test('If-None-Match matches X-List-Sig', () => {
  const req = { query: {}, headers: { 'if-none-match': '"abc123"' } };
  const cond = parseListConditionals(req);
  assert.equal(listSigMatchesCondition('abc123', cond), true);
});

test('ifSig query still matches', () => {
  const req = { query: { ifSig: 'xyz' }, headers: {} };
  const cond = parseListConditionals(req);
  assert.equal(listSigMatchesCondition('xyz', cond), true);
});

test('normalizeEtagToken strips weak prefix', () => {
  assert.equal(normalizeEtagToken('W/"abc"'), 'abc');
});
