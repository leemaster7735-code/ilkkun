import assert from 'node:assert/strict';
import test from 'node:test';

import { mapFrontendToBackend } from './errandWriteMapper.ts';

test('심부름 write mapper는 출발지·MH 프로필을 싣고 구인·부동산 필드는 빼다', () => {
  const body = mapFrontendToBackend({
    name: '서류 전달',
    errandDepartureRoad: '강남',
    errandDestinationRoad: '역삼',
    matchRequesterPhone: '010-0000-0000',
    commuteImmediate: true,
    storeDeposit: '100',
    auctionInstantPrice: '200',
  });
  assert.equal(body.page, '심부룸');
  assert.equal(body.errandDepartureRoad, '강남');
  assert.equal(body.errandDestinationRoad, '역삼');
  assert.equal(body.matchRequesterPhone, '010-0000-0000');
  assert.equal('commuteImmediate' in body, false);
  assert.equal('storeDeposit' in body, false);
  assert.equal('auctionInstantPrice' in body, false);
});
