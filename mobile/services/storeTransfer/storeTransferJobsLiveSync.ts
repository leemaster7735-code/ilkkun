/** 부동산 진행탭 — 공용 useGlobalJobsLiveSync 경계 */
import {
  filterRowsByRemovedJobIds,
  useGlobalJobsLiveSync,
  type GlobalJobsLiveSyncOpts,
} from '../../hooks/useGlobalJobsLiveSync';
import { storeTransferMenuListRefresh } from '../storeTransfer/storeTransferListRefresh';

export { filterRowsByRemovedJobIds };

export function useStoreTransferJobsLiveSync(opts: GlobalJobsLiveSyncOpts): void {
  useGlobalJobsLiveSync({ menuListRefresh: storeTransferMenuListRefresh, ...opts });
}
