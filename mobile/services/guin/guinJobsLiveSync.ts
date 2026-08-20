/** 구인 진행탭·목록 — 공용 useGlobalJobsLiveSync 경계 */
import {
  filterRowsByRemovedJobIds,
  useGlobalJobsLiveSync,
  type GlobalJobsLiveSyncOpts,
} from '../../hooks/useGlobalJobsLiveSync';
import { guinMenuListRefresh } from '../guin/guinListRefresh';

export { filterRowsByRemovedJobIds };

export function useGuinJobsLiveSync(
  opts: Omit<GlobalJobsLiveSyncOpts, 'pageTitle'> & { pageTitle?: string },
): void {
  useGlobalJobsLiveSync({
    pageTitle: opts.pageTitle ?? '구인',
    menuListRefresh: guinMenuListRefresh,
    ...opts,
  });
}
