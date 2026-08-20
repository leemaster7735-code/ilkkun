/**
 * 심부름 목록·매칭탭 — PC 관리자 삭제·변경 SSE/BC 반영.
 * 공용 `useGlobalJobsLiveSync` 는 이 모듈에서만 import (UI 격리).
 */
import {
  filterRowsByRemovedJobIds,
  useGlobalJobsLiveSync,
  type GlobalJobsLiveSyncOpts,
} from '../../hooks/useGlobalJobsLiveSync';
import { errandMenuListRefresh } from '../errand/errandListRefresh';

export { filterRowsByRemovedJobIds };

export function useErrandJobsLiveSync(
  opts: Omit<GlobalJobsLiveSyncOpts, 'pageTitle'> & { pageTitle?: string },
): void {
  useGlobalJobsLiveSync({
    pageTitle: opts.pageTitle ?? '심부름',
    menuListRefresh: errandMenuListRefresh,
    ...opts,
  });
}
