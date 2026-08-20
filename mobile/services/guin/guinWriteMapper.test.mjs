import assert from 'node:assert/strict';
import test from 'node:test';

import { mapFrontendToBackend } from './guinWriteMapper.ts';

test('구인 write mapper는 출근·면접 필드를 싣고 상품·부동산 필드는 빼다', () => {
  const body = mapFrontendToBackend({
    name: '카페 직원',
    commuteImmediate: true,
    interviewTime: '14:00',
    employmentType: '정규',
    auctionInstantPrice: '9000',
    storeDeposit: '500',
    errandDepartureRoad: '서울',
  });
  assert.equal(body.page, '구인');
  assert.equal(body.matchSourcePage, '구인');
  assert.equal(body.type, 'posting');
  assert.equal(body.commuteImmediate, true);
  assert.equal(body.interviewTime, '14:00');
  assert.equal('auctionInstantPrice' in body, false);
  assert.equal('storeDeposit' in body, false);
  assert.equal('errandDepartureRoad' in body, false);
});
