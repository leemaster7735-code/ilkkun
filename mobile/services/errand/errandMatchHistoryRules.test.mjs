import test from 'node:test';
import assert from 'node:assert/strict';
import {
  statusAfterBackendToFrontend,
  normalizeErrandEpochMs,
  enrichOneErrandMatchHistoryJobForApi,
  normalizeErrandMatchHistoryRowsForApi,
  errandMatchHistoryMergeKey,
  errandMatchHistoryStatusForBackendWrite,
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  ERRAND_COMPLETED_PAGE_TITLE,
  isErrandCategoryRow,
  isErrandIsolationTableOriginRow,
  normalizeErrandLegacyListingStatus,
  applyPublicJobsOutputPipeline,
  jobForPublicApiResponse,
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
  isRecruitMatchHistoryByMenuMetadata,
  isErrandOriginListingRow,
  errandKeywordsInNormalizedCompact,
  errandActivePendingApplicantCount,
} from './errandMatchHistoryRules.mjs';

test('MH: status 누락 + errandStatus matching → 확정대기', () => {
  const raw = {
    isMatchHistory: true,
    category: ERRAND_CATEGORY_CANONICAL,
    errandStatus: 'matching',
    matchOriginId: 'origin1',
    matchRequesterUserId: 'u1',
  };
  assert.equal(statusAfterBackendToFrontend(raw), '확정대기');
});

test('MH: status 대기중 → 추론', () => {
  const raw = {
    isMatchHistory: true,
    category: ERRAND_CATEGORY_CANONICAL,
    status: '대기중',
    errandStatus: 'matching',
    matchOriginId: 'o',
  };
  assert.equal(statusAfterBackendToFrontend(raw), '확정대기');
});

test('비 MH: 빈 status → 대기중', () => {
  const raw = { category: '구인', type: 'posting' };
  assert.equal(statusAfterBackendToFrontend(raw), '대기중');
});

test('epoch 초 → ms', () => {
  assert.equal(normalizeErrandEpochMs(1_700_000_000), 1_700_000_000_000);
});

test('enrichOne: deadline 초 단위 정규화', () => {
  const j = {
    id: 'mh1',
    isMatchHistory: true,
    category: ERRAND_CATEGORY_CANONICAL,
    status: '',
    errandStatus: 'matching',
    errandDeadlineAt: 1_700_000_000,
    matchOriginId: 'x',
  };
  const out = enrichOneErrandMatchHistoryJobForApi(j);
  assert.equal(out.errandDeadlineAt, 1_700_000_000_000);
  assert.equal(out.status, '확정대기');
});

test('normalizeErrandMatchHistoryRowsForApi: 비배열 passthrough', () => {
  assert.equal(normalizeErrandMatchHistoryRowsForApi(null), null);
});

test('normalizeErrandLegacyListingStatus: 심부름 구인중→대기중', () => {
  const out = normalizeErrandLegacyListingStatus([
    { id: '1', category: ERRAND_CATEGORY_CANONICAL, status: '구인중' },
    { id: '2', category: '구인', status: '구인중' },
  ]);
  assert.equal(out[0].status, '대기중');
  assert.equal(out[1].status, '구인중');
});

test('normalizeErrandLegacyListingStatus: 심부룸 구인중→대기중', () => {
  const out = normalizeErrandLegacyListingStatus([{ id: '1', category: ERRAND_SUBPAGE_OR_LIST_CONTEXT, status: '구인중' }]);
  assert.equal(out[0].status, '대기중');
});

test('applyPublicJobsOutputPipeline: MH + legacy', () => {
  const rows = applyPublicJobsOutputPipeline([
    { id: 'a', category: ERRAND_CATEGORY_CANONICAL, status: '구인중', isMatchHistory: false },
    {
      id: 'b',
      category: ERRAND_CATEGORY_CANONICAL,
      isMatchHistory: true,
      errandStatus: 'matching',
      matchOriginId: 'o',
    },
  ]);
  assert.equal(rows[0].status, '대기중');
  assert.equal(rows[1].status, '확정대기');
});

test('jobForPublicApiResponse 단건', () => {
  const one = jobForPublicApiResponse({
    id: 'x',
    category: ERRAND_CATEGORY_CANONICAL,
    isMatchHistory: true,
    errandStatus: 'matching',
    matchOriginId: 'o',
  });
  assert.equal(one.status, '확정대기');
});

test('isErrandMatchHistoryRow: null/비객체 false', () => {
  assert.equal(isErrandMatchHistoryRow(null), false);
  assert.equal(isErrandMatchHistoryRow(undefined), false);
});

test('ERRAND_CATEGORY_CANONICAL / ERRAND_SUBPAGE_OR_LIST_CONTEXT', () => {
  assert.equal(ERRAND_CATEGORY_CANONICAL, '심부름');
  assert.equal(ERRAND_SUBPAGE_OR_LIST_CONTEXT, '심부룸');
  assert.equal(ERRAND_COMPLETED_PAGE_TITLE, '심부름완료');
});

test('isErrandCategoryRow: 심부름·심부룸·trim', () => {
  assert.equal(isErrandCategoryRow({ category: ERRAND_CATEGORY_CANONICAL }), true);
  assert.equal(isErrandCategoryRow({ category: ' 심부룸 ' }), true);
  assert.equal(isErrandCategoryRow({ category: '구인' }), false);
  assert.equal(isErrandCategoryRow(null), false);
});

test('isErrandCategoryRow: category 비어도 page·employmentType 으로 심부름 판별', () => {
  assert.equal(isErrandCategoryRow({ category: '기타', page: ERRAND_SUBPAGE_OR_LIST_CONTEXT }), true);
  assert.equal(
    isErrandCategoryRow({ category: '기타', matchSourcePage: ERRAND_CATEGORY_CANONICAL }),
    true,
  );
  assert.equal(isErrandCategoryRow({ category: '기타', employmentType: ERRAND_CATEGORY_CANONICAL }), true);
  assert.equal(isErrandCategoryRow({ category: '기타', page: '구인' }), false);
});

test('errandKeywordsInNormalizedCompact', () => {
  assert.equal(errandKeywordsInNormalizedCompact('xxx심부름yyy'), true);
  assert.equal(errandKeywordsInNormalizedCompact('심부룸게시판'), true);
  assert.equal(errandKeywordsInNormalizedCompact('myerrandpage'), true);
  assert.equal(errandKeywordsInNormalizedCompact('구인'), false);
});

test('isErrandMatchHistoryRow: 심부룸+MH', () => {
  assert.equal(
    isErrandMatchHistoryRow({ category: ERRAND_SUBPAGE_OR_LIST_CONTEXT, isMatchHistory: true, matchOriginId: 'o' }),
    true,
  );
});

test('mergeKey: 심부룸 카테고리', () => {
  assert.equal(
    errandMatchHistoryMergeKey({
      isMatchHistory: true,
      category: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
      matchOriginId: 'a',
      matchRequesterUserId: 'b',
    }),
    'a::b',
  );
});

test('isErrandOriginListingRow: 심부름 원글', () => {
  assert.equal(isErrandOriginListingRow({ category: ERRAND_CATEGORY_CANONICAL, isMatchHistory: false }), true);
  assert.equal(isErrandOriginListingRow({ category: ERRAND_CATEGORY_CANONICAL }), true);
  assert.equal(isErrandOriginListingRow({ category: ERRAND_SUBPAGE_OR_LIST_CONTEXT, isMatchHistory: false }), true);
  assert.equal(isErrandOriginListingRow({ category: ERRAND_CATEGORY_CANONICAL, isMatchHistory: true }), false);
  assert.equal(isErrandOriginListingRow({ category: '구인', isMatchHistory: false }), false);
  assert.equal(isErrandOriginListingRow(null), false);
});

test('errandMatchHistoryStatusForBackendWrite: 비MH → null', () => {
  assert.equal(errandMatchHistoryStatusForBackendWrite({ category: '구인' }), null);
  assert.equal(errandMatchHistoryStatusForBackendWrite({ category: ERRAND_CATEGORY_CANONICAL, isMatchHistory: false }), null);
});

test('errandMatchHistoryStatusForBackendWrite: MH 대기중·빈값 → 추론', () => {
  const base = {
    category: ERRAND_CATEGORY_CANONICAL,
    isMatchHistory: true,
    errandStatus: 'matching',
    matchOriginId: 'o',
  };
  assert.equal(errandMatchHistoryStatusForBackendWrite({ ...base, status: '대기중' }), '확정대기');
  assert.equal(errandMatchHistoryStatusForBackendWrite({ ...base, status: '' }), '확정대기');
});

test('errandMatchHistoryStatusForBackendWrite: MH 명시 상태 유지', () => {
  assert.equal(
    errandMatchHistoryStatusForBackendWrite({
      category: ERRAND_CATEGORY_CANONICAL,
      isMatchHistory: true,
      status: '매칭중',
    }),
    '매칭중',
  );
});

test('mergeKey', () => {
  assert.equal(
    errandMatchHistoryMergeKey({
      isMatchHistory: true,
      category: ERRAND_CATEGORY_CANONICAL,
      matchOriginId: 'a',
      matchRequesterUserId: 'b',
    }),
    'a::b',
  );
});

test('likely MH: category 기타 + errandMatchRequestedAt → isLikely true, strict MH false', () => {
  const raw = {
    isMatchHistory: true,
    category: '기타',
    status: '대기중',
    errandMatchRequestedAt: 1_700_000_000_000,
    matchOriginId: 'oid',
    matchRequesterUserId: 'u1',
  };
  assert.equal(isErrandMatchHistoryRow(raw), false);
  assert.equal(isLikelyErrandMatchHistoryRow(raw), true);
  assert.equal(statusAfterBackendToFrontend(raw), '확정대기');
  assert.equal(errandMatchHistoryMergeKey(raw), 'oid::u1');
  const enriched = enrichOneErrandMatchHistoryJobForApi(raw);
  assert.equal(enriched.category, ERRAND_CATEGORY_CANONICAL);
  assert.equal(enriched.status, '확정대기');
});

test('likely MH: category 누락 + errandDeadlineAt', () => {
  const raw = {
    isMatchHistory: true,
    status: '',
    errandDeadlineAt: 1_700_000_000,
    matchOriginId: 'o2',
    matchRequesterName: '홍길동',
  };
  assert.equal(isLikelyErrandMatchHistoryRow(raw), true);
  assert.equal(statusAfterBackendToFrontend(raw), '확정대기');
  assert.equal(errandMatchHistoryMergeKey(raw), 'o2::name:홍길동');
});

test('errandActivePendingApplicantCount', () => {
  const items = [
    {
      isMatchHistory: true,
      category: ERRAND_CATEGORY_CANONICAL,
      matchOriginId: 'o1',
      status: '확정대기',
    },
    {
      isMatchHistory: true,
      category: ERRAND_CATEGORY_CANONICAL,
      matchOriginId: 'o1',
      status: '매칭완료',
    },
  ];
  assert.equal(errandActivePendingApplicantCount('o1', items), 1);
  assert.equal(errandActivePendingApplicantCount('o2', items), 0);
});

test('심부름 MH: category 누락·type=posting 이어도 errand 신호면 recruit 휴리스틱 제외', () => {
  const row = {
    isMatchHistory: true,
    category: '기타',
    type: 'posting',
    matchOriginId: 'origin-errand-missing-cat',
    matchSourcePage: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
    status: '확정대기',
    errandStatus: 'matching',
    errandMatchRequestedAt: 1_700_000_000_000,
    matchRequesterUserId: 'u-applicant',
  };
  assert.equal(isRecruitMatchHistoryByMenuMetadata(row), false);
  assert.equal(isLikelyErrandMatchHistoryRow(row), true);
});

test('심부름 MH: type=posting·matchOriginId 상속 — category 로 심부름 MH 판별', () => {
  const row = {
    isMatchHistory: true,
    category: ERRAND_CATEGORY_CANONICAL,
    type: 'posting',
    matchOriginId: 'origin-1',
    matchSourcePage: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
    status: '확정대기',
    matchRequesterUserId: 'u-applicant',
  };
  assert.equal(isErrandMatchHistoryRow(row), true);
  assert.equal(isErrandCategoryRow(row), true);
  assert.equal(String(row.type), 'posting');
});

test('구인 MH: errandMatchRequestedAt 있어도 심부름으로 오분류하지 않음', () => {
  const row = {
    isMatchHistory: true,
    category: '구인',
    type: 'posting',
    matchOriginId: 'origin-guin-1',
    matchSourcePage: '구인',
    status: '매칭확정',
    errandMatchRequestedAt: 1_700_000_000_000,
    matchedAt: 1_700_000_000_000,
    matchRequesterUserId: 'u-applicant',
  };
  assert.equal(isRecruitMatchHistoryByMenuMetadata(row), true);
  assert.equal(isLikelyErrandMatchHistoryRow(row), false);
  assert.equal(isErrandMatchHistoryRow(row), false);
  const enriched = enrichOneErrandMatchHistoryJobForApi(row);
  assert.equal(enriched.category, '구인');
});

test('오염된 category=심부름 + matchSourcePage=구인 → 구인 MH 로 복원', () => {
  const row = {
    isMatchHistory: true,
    category: ERRAND_CATEGORY_CANONICAL,
    type: 'posting',
    matchOriginId: 'origin-guin-2',
    matchSourcePage: '구인',
    status: '매칭확정',
    errandMatchRequestedAt: 1_700_000_000_000,
  };
  assert.equal(isRecruitMatchHistoryByMenuMetadata(row), true);
  assert.equal(isErrandMatchHistoryRow(row), false);
  assert.equal(isLikelyErrandMatchHistoryRow(row), false);
  const enriched = enrichOneErrandMatchHistoryJobForApi(row);
  assert.equal(enriched.category, ERRAND_CATEGORY_CANONICAL);
});

test('isErrandIsolationTableOriginRow: category 기타·page 없어도 errand 테이블 원글', () => {
  assert.equal(isErrandIsolationTableOriginRow({ category: '기타', type: 'posting' }), true);
  assert.equal(isErrandIsolationTableOriginRow({ category: '기타' }), true);
  assert.equal(isErrandIsolationTableOriginRow({ category: '구인' }), false);
  assert.equal(isErrandIsolationTableOriginRow({ isMatchHistory: true, category: '심부름' }), false);
});
