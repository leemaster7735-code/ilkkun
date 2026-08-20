/** 상품경매 진행탭 — 공용 useGlobalJobsLiveSync 경계 */
import {
  filterRowsByRemovedJobIds,
  useGlobalJobsLiveSync,
  type GlobalJobsLiveSyncOpts,
} from '../../hooks/useGlobalJobsLiveSync';
import { auctionMenuListRefresh } from '../auction/auctionListRefresh';

export { filterRowsByRemovedJobIds };

export function useAuctionJobsLiveSync(opts: GlobalJobsLiveSyncOpts): void {
  useGlobalJobsLiveSync({ menuListRefresh: auctionMenuListRefresh, ...opts });
}
