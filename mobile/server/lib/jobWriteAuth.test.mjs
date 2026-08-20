import test from 'node:test';
import assert from 'node:assert/strict';

function normalizeLoginId(id) {
  return String(id || '').trim().toLowerCase();
}

function jobMemberNoValues(job) {
  return [
    ...new Set(
      [job?.memberNo, job?.authorMemberNo, job?.employerMemberNo]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean),
    ),
  ];
}

function bearerMemberNoMatchesJob(job, bearerMemberNo) {
  const mn = String(bearerMemberNo || '').trim();
  if (!mn) return false;
  return jobMemberNoValues(job).includes(mn);
}

test('bearerMemberNoMatchesJob matches authorMemberNo', () => {
  assert.equal(
    bearerMemberNoMatchesJob({ authorMemberNo: 'M-1001' }, 'M-1001'),
    true,
  );
  assert.equal(
    bearerMemberNoMatchesJob({ userId: 'other' }, 'M-1001'),
    false,
  );
});

test('normalizeLoginId lowercases', () => {
  assert.equal(normalizeLoginId('User@Mail.COM'), 'user@mail.com');
});
