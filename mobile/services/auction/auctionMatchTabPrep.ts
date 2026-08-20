import {
  dedupeAuctionMatchHistoryRows,
  isAuctionMatchTabVisibleRow,
} from './auctionMatchHelpers';
import { filterOutDeletedAuctionJobsPreservingReappliedMatchHistory } from './auctionMatchHistoryVisibility';

export function prepareAuctionMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
  userName: string,
): Record<string, unknown>[] {
  let data = rows.filter((row) => isAuctionMatchTabVisibleRow(row, userName));
  data = filterOutDeletedAuctionJobsPreservingReappliedMatchHistory(data);
  data = dedupeAuctionMatchHistoryRows(data);
  return data;
}
