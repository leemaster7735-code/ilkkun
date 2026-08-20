import assert from 'node:assert/strict';
import test from 'node:test';

import { activeMatchHistoryRowForViewer } from '../menuIsolation/menuActiveProgressTradeChat';

test('activeMatchHistoryRowForViewer — 구인 등록자는 matchOriginAuthorUserId 로 채팅 활성', () => {
  const ownerUid = 'corp-owner-1';
  const applicantUid = 'worker-applicant-1';
  const row = {
    id: 'mh_recruit_100_worker-applicant-1',
    isMatchHistory: true,
    status: '구인매칭진행',
    matchSourcePage: '구인',
    matchOriginId: '100',
    matchOriginAuthorUserId: ownerUid,
    matchRequesterUserId: applicantUid,
  };
  assert.equal(
    activeMatchHistoryRowForViewer(row, { authUserId: ownerUid, userName: '상호' }),
    true,
  );
  assert.equal(
    activeMatchHistoryRowForViewer(row, { authUserId: applicantUid, userName: '신청자' }),
    true,
  );
  assert.equal(
    activeMatchHistoryRowForViewer(row, { authUserId: 'other-user', userName: '다른사람' }),
    false,
  );
});
