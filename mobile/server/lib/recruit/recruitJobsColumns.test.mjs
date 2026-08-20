import test from 'node:test';
import assert from 'node:assert/strict';
import {
  projectRecruitJobColumns,
  projectRecruitMatchColumns,
} from './recruitJobsColumns.mjs';

test('projectRecruitJobColumns: zonecode + adEndDate + status', () => {
  const g = projectRecruitJobColumns({
    status: '구인중',
    authorLoginId: 'PosterA',
    isDeleted: false,
    recruitWorkZonecode: '01073',
    category: '건설·현장',
    adEndDate: '2026-08-03',
  });
  assert.equal(g.statusEnum, '구인중');
  assert.equal(g.authorLoginId, 'postera');
  assert.equal(g.isDeleted, false);
  assert.equal(g.regionCode, '01073');
  assert.equal(g.jobType, '건설·현장');
  assert.ok(g.listingDeadlineAt instanceof Date);
  assert.equal(g.lat, null);
});

test('projectRecruitMatchColumns: origin + requester userId', () => {
  const g = projectRecruitMatchColumns({
    matchOriginId: '1781127666945',
    matchRequesterUserId: 'RunnerX',
    status: '구인매칭진행',
    hideFromMatchList: true,
  });
  assert.equal(g.originId, '1781127666945');
  assert.equal(g.requesterLoginId, 'runnerx');
  assert.equal(g.statusEnum, '구인매칭진행');
  assert.equal(g.hideFromMatchList, true);
});
