/**
 * 심부름 매칭 탭 — errand_match 테이블만 조회 (전체 MH full-list 금지).
 */
import {
  errandMatchHistoryRepo,
  snapshotJobsMatchHistoryPeekCache,
} from './errandRepoAccess';
import { filterOutDeletedJobs } from './errandDeletedJobs';
import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import {
  filterErrandMatchTabVisibleRow as filterVisible,
  type ErrandMatchTabViewer,
} from './errandMatchTabFilter';

export type { ErrandMatchTabViewer };

export async function fetchErrandMatchHistories(opts?: {
  bustLiveCache?: boolean;
}): Promise<Record<string, unknown>[]> {
  const full = await errandMatchHistoryRepo.getJobsFullListForMatchHistory(undefined, {
    bustLiveCache: opts?.bustLiveCache === true,
  });
  const list = Array.isArray(full) ? full : [];
  const mh = list.filter((row) => {
    const r = row as Record<string, unknown>;
    if ((r as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
    return isErrandMatchHistoryRow(r) || isLikelyErrandMatchHistoryRow(r);
  }) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}

/**
 * peek 캐시(로컬 낙관적 seed)에서 심부름 MH 행만 읽는다.
 * 매칭 신청 직후 `seedJobsMatchHistoryPeekCache` 로 넣은 행이 서버 조회 완료 전/직후에
 * 사라지지 않도록, 매칭 탭이 서버 결과와 병합하는 용도.
 */
export function peekErrandMatchHistories(): Record<string, unknown>[] {
  const snap = snapshotJobsMatchHistoryPeekCache() || [];
  const mh = (Array.isArray(snap) ? snap : []).filter((row) => {
    const r = row as Record<string, unknown>;
    if ((r as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
    return isErrandMatchHistoryRow(r) || isLikelyErrandMatchHistoryRow(r);
  }) as Record<string, unknown>[];
  return filterOutDeletedJobs(mh) as Record<string, unknown>[];
}

export { filterVisible as filterErrandMatchTabVisibleRow };
