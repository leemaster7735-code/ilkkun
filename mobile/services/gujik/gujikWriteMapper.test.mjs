import assert from 'node:assert/strict';
import test from 'node:test';

import { mapFrontendToBackend } from './gujikWriteMapper.ts';

test('구직 write mapper는 seeker 이고 고용형태를 비운다', () => {
  const body = mapFrontendToBackend({
    name: '사무직 희망',
    employmentType: '정규',
    commuteStartDate: '2026-08-01',
    storeDeposit: '1',
  });
  assert.equal(body.type, 'seeker');
  assert.equal(body.page, '구직');
  assert.equal(body.employmentType, null);
  assert.equal(body.commuteStartDate, null);
  assert.equal('storeDeposit' in body, false);
});
