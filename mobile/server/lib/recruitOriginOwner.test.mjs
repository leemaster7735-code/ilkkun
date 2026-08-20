import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectOriginOwnerLoginIds,
  ensureOriginOwnerFields,
  originOwnerLoginMatches,
  pickOriginOwnerLoginIdForMhStamp,
} from './recruitOriginOwner.mjs';

test('collectOriginOwnerLoginIds normalizes and dedupes', () => {
  const ids = collectOriginOwnerLoginIds({
    authorUserId: 'Test_Employer',
    userId: 'test_employer',
    createdBy: 'other',
  });
  assert.deepEqual(ids, ['test_employer', 'other']);
});

test('pickOriginOwnerLoginIdForMhStamp prefers authorUserId', () => {
  assert.equal(
    pickOriginOwnerLoginIdForMhStamp({ authorUserId: 'emp1', userId: 'emp2' }),
    'emp1',
  );
});

test('ensureOriginOwnerFields resolves memberNo via map', async () => {
  const origin = { memberNo: 'UN-100', name: '테스트' };
  const filled = await ensureOriginOwnerFields(origin, {
    getApprovedMemberNoByLoginIdMap: async () => ({ employer_a: 'UN-100' }),
  });
  assert.equal(filled.authorUserId, 'employer_a');
  assert.equal(filled.userId, 'employer_a');
});

test('originOwnerLoginMatches', () => {
  assert.equal(
    originOwnerLoginMatches({ authorUserId: 'emp1' }, 'EMP1'),
    true,
  );
  assert.equal(originOwnerLoginMatches({ memberNo: 'X' }, 'emp1'), false);
});
