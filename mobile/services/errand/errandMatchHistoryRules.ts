/**
 * TypeScript 진입점 — 구현은 `errandMatchHistoryRules.mjs` 단일 파일.
 * Vite/tsconfig 의 `@ilkkun/errand-rules` 는 본 파일을 가리키며,
 * 상수는 리터럴 타입으로 좁혀 `Record<FeeMenuKey, …>` 등과 정합됩니다.
 * `ERRAND_CATEGORY_CANONICAL` 은 `packages/ilkkun-api` 의 `errandCanonical.ts` 와 동일 문자열 — 변경 후 루트 `npm run verify:all` 또는 `verify:contracts`.
 */

export {
  normalizeErrandEpochMs,
  isErrandCategoryRow,
  isErrandIsolationTableOriginRow,
  errandKeywordsInNormalizedCompact,
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
  isRecruitMatchHistoryByMenuMetadata,
  isErrandOriginListingRow,
  inferErrandMatchHistoryStatus,
  errandMatchHistoryStatusForBackendWrite,
  statusAfterBackendToFrontend,
  applyErrandMatchHistoryEpochFields,
  errandMatchHistoryMergeKey,
  isErrandMatchHistoryProgressPendingStatus,
  errandActivePendingApplicantCount,
  enrichOneErrandMatchHistoryJobForApi,
  normalizeErrandMatchHistoryRowsForApi,
  normalizeErrandLegacyListingStatus,
  applyPublicJobsOutputPipeline,
  jobForPublicApiResponse,
} from './errandMatchHistoryRules.mjs';

import {
  ERRAND_CATEGORY_CANONICAL as _errandCategoryCanonical,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT as _errandSubpageOrListContext,
  ERRAND_COMPLETED_PAGE_TITLE as _errandCompletedPageTitle,
} from './errandMatchHistoryRules.mjs';

export const ERRAND_CATEGORY_CANONICAL = _errandCategoryCanonical as '심부름';
export const ERRAND_SUBPAGE_OR_LIST_CONTEXT = _errandSubpageOrListContext as '심부룸';
export const ERRAND_COMPLETED_PAGE_TITLE = _errandCompletedPageTitle as '심부름완료';
