/** 심부름 전용 repo 진입점 */
export {
  errandRealRepo as errandRepo,
  ERRAND_LIST_PAGE_SIZE,
  peekErrandListForInstantUI,
  invalidateErrandListLiveCache,
} from '../repositories/errandRepo';
export type { ErrandListPageResult } from '../repositories/errandRepo';
export { usersRealRepo as usersRepo } from '../repositories/usersRepo';

import { errandRealRepo } from '../repositories/errandRepo';
import { ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';
import { invalidateJobsListLiveCache as invListBase } from '../repositories/jobsListCache';
import {
  invalidateJobsMatchHistoryLiveCache as invMhBase,
  removeJobsMatchHistoryPeekRows as removeMhPeekBase,
  seedJobsMatchHistoryPeekCache as seedMhBase,
  snapshotJobsMatchHistoryPeekCache as snapMhBase,
  type Job,
} from '../repositories/jobsRepo';
import { ENDPOINTS } from '../api/endpoints';
import { createMenuMatchListHttp } from '../menuIsolation/createMenuMatchListHttp';
import { mapBackendToFrontend } from './errandJobMapper';

const MENU_SCOPE = 'errand';
/** 목록·MH 조회 컨텍스트 — 실제 저장값(`page`/`matchSourcePage`)과 동일한 표기(`심부룸`). */
const LIST_CONTEXT = ERRAND_SUBPAGE_OR_LIST_CONTEXT;

export function invalidateJobsListLiveCache(context?: string): void {
  invListBase(String(context || LIST_CONTEXT).trim() || LIST_CONTEXT);
}

export function invalidateJobsMatchHistoryLiveCache(): void {
  invMhBase(MENU_SCOPE);
}

export function seedJobsMatchHistoryPeekCache(mhRows: Job[]): void {
  seedMhBase(mhRows, MENU_SCOPE);
}

/**
 * 심부름 MH peek 스냅샷 — 매칭 신청 직후 seed 된 낙관적 행을 읽는다.
 * 매칭 탭이 서버 조회로 peek 를 덮어쓰기 전에 이 값을 먼저 확보해 병합해야
 * (stale/빈 응답) 방금 만든 매칭이 사라지지 않는다.
 */
export function snapshotJobsMatchHistoryPeekCache(): Job[] | null {
  return snapMhBase(MENU_SCOPE);
}

/** 매칭 취소·삭제 — peek MH 캐시에서 즉시 제거(진행 탭·목록 재병합 회귀 방지) */
export function removeErrandMatchHistoryPeekRows(removeIds: Iterable<string>): void {
  removeMhPeekBase(removeIds, MENU_SCOPE);
}

/** 심부름 MH — GET /api/errand/matches */
export const errandMatchHistoryRepo = createMenuMatchListHttp({
  listPath: ENDPOINTS.ERRAND.MATCH_LIST,
  menuScope: MENU_SCOPE,
  mapRow: mapBackendToFrontend,
});

/** 등록 모달 편집용 상세 */
export async function getJobDetail(id: string) {
  return errandRealRepo.getErrandDetail(id);
}

export const USE_MOCK_FLAG =
  String((import.meta as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK || '')
    .trim()
    .toLowerCase() === 'true';
