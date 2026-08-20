/** 일당 진행탭·목록 — 공용 useGlobalJobsLiveSync 경계 */
import {
  filterRowsByRemovedJobIds,
  useGlobalJobsLiveSync,
  type GlobalJobsLiveSyncOpts,
} from '../../hooks/useGlobalJobsLiveSync';

export { filterRowsByRemovedJobIds };

export function useDailyJobsLiveSync(
  opts: Omit<GlobalJobsLiveSyncOpts, 'pageTitle'> & { pageTitle?: string },
): void {
  useGlobalJobsLiveSync({ pageTitle: opts.pageTitle ?? '일당', ...opts });
}
