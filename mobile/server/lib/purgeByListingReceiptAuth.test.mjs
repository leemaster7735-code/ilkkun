import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PURGE_LISTING_RECEIPT_AUTH_REV,
  allowUltimateGhostCleanup,
  applyUltimateGhostCleanupOwnership,
  bearerMemberNoMatchesJob,
  collectSeedOriginIds,
  jobIdInSet,
  normJobId,
  normMemberNo,
  normReceiptKey,
  receiptKeysMatch,
  registrantOwnsOriginViaMhRows,
  resolveOwnedOriginIdsForPurge,
  sameJobId,
} from './purgeByListingReceiptAuth.mjs';

test('auth rev v3', () => {
  assert.equal(PURGE_LISTING_RECEIPT_AUTH_REV, 'v3-20260530-ultimate-cleanup');
});

test('receiptKeysMatch ignores dashes and spaces', () => {
  assert.equal(receiptKeysMatch('GUIN-2026-001', 'GUIN2026001'), true);
  assert.equal(receiptKeysMatch('GUIN 2026 001', 'GUIN2026001'), true);
  assert.equal(normReceiptKey('guin-abc'), 'GUINABC');
});

test('sameJobId matches number and string', () => {
  assert.equal(sameJobId(1738123456789, '1738123456789'), true);
});

test('ultimate ghost cleanup injects owned origin', () => {
  const owned = new Set();
  const r = applyUltimateGhostCleanupOwnership(owned, '999', 'user@test.com', '');
  assert.equal(r.ultimateCleanup, true);
  assert.equal(jobIdInSet('999', owned), true);
});

test('allowUltimateGhostCleanup requires originJobId and bearer identity', () => {
  assert.equal(allowUltimateGhostCleanup('42', 'a@b.c', ''), true);
  assert.equal(allowUltimateGhostCleanup('', 'a@b.c', ''), false);
  assert.equal(allowUltimateGhostCleanup('42', '', ''), false);
});

test('resolveOwnedOriginIdsForPurge ultimate when MH missing', async () => {
  const owned = await resolveOwnedOriginIdsForPurge({
    list: [],
    seedOriginIds: new Set(['777']),
    optionalOriginId: '777',
    loginId: 'corp@test.com',
    bearerMemberNo: 'M1',
    req: {},
    routeLabel: 'test',
    assertJobWriteAllowed: () => ({ allowed: false }),
    isAdminBearerRequest: () => false,
    readJobById: async () => null,
  });
  assert.equal(owned.ultimateCleanup, true);
  assert.equal(jobIdInSet('777', owned.ownedOriginIds), true);
});

test('collectSeedOriginIds matches receipt without dash', () => {
  const list = [
    { id: 1, isMatchHistory: false, listingReceiptNo: 'AB-12-34' },
  ];
  const seeds = collectSeedOriginIds(list, normReceiptKey('AB1234'), '');
  assert.equal(jobIdInSet('1', seeds), true);
});

test('bearerMemberNoMatchesJob compares String memberNo from JSON number', () => {
  assert.equal(bearerMemberNoMatchesJob({ authorMemberNo: 1001 }, '1001'), true);
});

test('registrantOwnsOriginViaMhRows when origin row already deleted', () => {
  const loginId = 'corp@test.com';
  const assertFn = ({ job }) => {
    if (String(job.authorUserId).toLowerCase() === loginId) return { allowed: true };
    return { allowed: false };
  };
  const list = [
    {
      id: 'mh1',
      isMatchHistory: true,
      matchOriginId: '999',
      matchOriginAuthorUserId: 'corp@test.com',
    },
  ];
  assert.equal(
    registrantOwnsOriginViaMhRows(list, '999', assertFn, { loginId, bearerMemberNo: '' }),
    true,
  );
});

test('normMemberNo trims', () => {
  assert.equal(normMemberNo(' 12 '), '12');
  assert.equal(normJobId(99), '99');
});
