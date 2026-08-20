import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOwnerMirrorRow,
  ensureRecruitMhViewerFieldsForLogin,
  isRecruitMhViewerScopedRow,
  preferRecruitMhViewerPairRows,
  stampApplicantViewerRow,
} from './recruitMhViewerRows.mjs';

test('stampApplicantViewerRow sets mhViewerUserId', () => {
  const row = stampApplicantViewerRow({ id: 'mh_base', isMatchHistory: true }, 'Applicant1');
  assert.equal(row.mhViewerScoped, true);
  assert.equal(row.mhViewerUserId, 'applicant1');
  assert.equal(row.mhViewerRole, 'applicant');
});

test('buildOwnerMirrorRow sets registrant viewer id', () => {
  const applicant = stampApplicantViewerRow({ id: 'mh_base', isMatchHistory: true }, 'applicant1');
  const owner = buildOwnerMirrorRow(applicant, 'Owner9');
  assert.ok(owner);
  assert.equal(owner.id, 'mh_base__own');
  assert.equal(owner.mhViewerUserId, 'owner9');
  assert.equal(owner.mhViewerRole, 'registrant');
});

test('ensureRecruitMhViewerFieldsForLogin backfills missing viewer id for registrant', () => {
  const raw = {
    id: '1782606841877__own',
    isMatchHistory: true,
    mhViewerScoped: true,
    mhViewerRole: 'registrant',
    matchOriginAuthorUserId: '1782606841877',
  };
  const out = ensureRecruitMhViewerFieldsForLogin(raw, '1782606841877');
  assert.equal(isRecruitMhViewerScopedRow(out), true);
  assert.equal(out.mhViewerUserId, '1782606841877');
});

test('ensureRecruitMhViewerFieldsForLogin preserves existing viewer id', () => {
  const raw = {
    id: 'mh_base',
    isMatchHistory: true,
    mhViewerScoped: true,
    mhViewerUserId: 'worker1',
  };
  const out = ensureRecruitMhViewerFieldsForLogin(raw, 'worker1');
  assert.equal(out.mhViewerUserId, 'worker1');
});

test('preferRecruitMhViewerPairRows drops applicant row when owner mirror is present', () => {
  const applicant = stampApplicantViewerRow(
    { id: 'mh_base', isMatchHistory: true, matchOriginAuthorUserId: 'owner9' },
    'applicant1',
  );
  const owner = buildOwnerMirrorRow(applicant, 'owner9');
  const kept = preferRecruitMhViewerPairRows([applicant, owner], 'owner9');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].id, 'mh_base__own');
});

test('preferRecruitMhViewerPairRows keeps applicant row when owner mirror is missing', () => {
  const applicant = stampApplicantViewerRow(
    { id: 'mh_base', isMatchHistory: true, matchOriginAuthorUserId: 'owner9' },
    'applicant1',
  );
  const kept = preferRecruitMhViewerPairRows([applicant], 'owner9');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].id, 'mh_base');
});
