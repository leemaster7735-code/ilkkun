import { dedupeStoreTransferMatchHistoryRows, isStoreTransferMatchHistoryRow } from './storeTransferMatchHelpers';
import { filterOutDeletedStoreJobsPreservingReappliedMatchHistory } from './storeTransferMatchHistoryVisibility';

/** 부동산 진행 탭 목록 준비 */
export function prepareStoreTransferMatchTabRows(
  rows: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  let data = rows.filter((row) => isStoreTransferMatchHistoryRow(row));
  data = filterOutDeletedStoreJobsPreservingReappliedMatchHistory(data);
  data = dedupeStoreTransferMatchHistoryRows(data);
  return data;
}
