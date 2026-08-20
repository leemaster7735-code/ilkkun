#!/usr/bin/env node
/**
 * listSigV1 — @ilkkun/api · mobile listSigV1.mjs · jobsPollSignature 동일 출력 검증.
 */
import { computeListSigV1 as sigApi } from '../packages/ilkkun-api/src/jobs/listSigV1.ts';
import { computeListSigV1 as sigMjs } from '../mobile/services/jobs/listSigV1.mjs';
import { jobsPollSignature } from '../mobile/services/jobs/jobsPollSignature.ts';

function assertEq(a, b, label) {
  if (a !== b) {
    console.error(`[verify-list-sig-contract] ${label}\n  api/mjs: ${a}\n  other:  ${b}`);
    process.exit(1);
  }
}

const empty = [];
assertEq(sigApi(empty), '0', 'empty api');
assertEq(sigMjs(empty), '0', 'empty mjs');
assertEq(jobsPollSignature(empty), '0', 'empty jobsPollSignature');

assertEq(sigApi(empty), sigMjs(empty), 'api vs mjs empty');
assertEq(sigApi(empty), jobsPollSignature(empty), 'api vs mobile empty');

const one = [
  {
    id: 'job-1',
    status: '구인중',
    recruitCurrent: 0,
    updatedAt: 1000,
  },
];
const bumped = [{ ...one[0], recruitCurrent: 1, updatedAt: 1000 }];

const s0 = sigApi(one);
const s1 = sigApi(bumped);
if (s0 === s1) {
  console.error('[verify-list-sig-contract] recruitCurrent change must change sig');
  process.exit(1);
}

assertEq(sigApi(one), sigMjs(one), 'api vs mjs row');
assertEq(sigApi(one), jobsPollSignature(one), 'api vs mobile row');
assertEq(sigApi(bumped), jobsPollSignature(bumped), 'bumped mobile');

const lenSame = [
  { id: 'a', status: 'x', updatedAt: 1, recruitCurrent: 0 },
  { id: 'b', status: 'y', updatedAt: 2, recruitCurrent: 0 },
];
const lenSameB = [
  { id: 'a', status: 'x', updatedAt: 1, recruitCurrent: 5 },
  { id: 'b', status: 'y', updatedAt: 2, recruitCurrent: 0 },
];
if (sigApi(lenSame) === sigApi(lenSameB)) {
  console.error('[verify-list-sig-contract] same length different acc must differ');
  process.exit(1);
}

console.log('[verify-list-sig-contract] OK listSigV1 aligned');
