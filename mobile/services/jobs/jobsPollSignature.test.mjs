import test from 'node:test';
import assert from 'node:assert/strict';
import { computeListSigV1 } from './listSigV1.mjs';
import { jobsPollSignature } from './jobsPollSignature.ts';
import { jobsMergedListUnchanged } from './jobsListUnchanged.ts';

test('listSigV1 empty', () => {
  assert.equal(computeListSigV1([]), '0');
  assert.equal(jobsPollSignature([]), '0');
});

test('jobsPollSignature matches listSigV1', () => {
  const rows = [{ id: 'a', status: '구인중', recruitCurrent: 0, updatedAt: 1 }];
  assert.equal(computeListSigV1(rows), jobsPollSignature(rows));
});

test('jobsPollSignature changes when recruit headcount changes', () => {
  const base = [{ id: 'a', status: '구인중', recruitCurrent: 0, updatedAt: 1 }];
  const bumped = [{ id: 'a', status: '구인중', recruitCurrent: 1, updatedAt: 1 }];
  assert.notEqual(jobsPollSignature(base), jobsPollSignature(bumped));
});

test('jobsPollSignature changes when matchRegistrantAckAt changes', () => {
  const base = [{ id: 'mh1', status: '매칭중', recruitCurrent: 0, updatedAt: 1 }];
  const acked = [
    {
      ...base[0],
      matchRegistrantAckAt: '2026-05-29T12:00:00.000Z',
    },
  ];
  assert.notEqual(jobsPollSignature(base), jobsPollSignature(acked));
});

test('jobsMergedListUnchanged detects identical merged rows', () => {
  const rows = [{ id: '1', status: '구인중', recruitCurrent: 2, updatedAt: 10 }];
  assert.equal(jobsMergedListUnchanged(rows, [...rows]), true);
  assert.equal(
    jobsMergedListUnchanged(rows, [{ id: '1', status: '구인중', recruitCurrent: 3, updatedAt: 10 }]),
    false,
  );
});
