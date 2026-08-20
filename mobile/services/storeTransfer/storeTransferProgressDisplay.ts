import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { isActiveProgressMatchRow } from '../progress/progressMatchTabDateFilter';
import { isStoreTransferMatchHistoryRow } from './storeTransferMatchHelpers';

/** 원글 기준 — 진행 중(취소·완료 제외) 부동산 매칭 건수 */
export function countActiveStoreTransferProgressForListing(
  matchRows: ReadonlyArray<Record<string, unknown>>,
  listingId: string | number | null | undefined,
): number {
  const oid = String(listingId ?? '').trim();
  if (!oid) return 0;
  let n = 0;
  for (const row of matchRows) {
    if (!isStoreTransferMatchHistoryRow(row)) continue;
    if (String((row as { matchOriginId?: string }).matchOriginId || '').trim() !== oid) {
      continue;
    }
    if (!isActiveProgressMatchRow(row)) continue;
    n += 1;
  }
  return n;
}

export function resolveStoreTransferListingId(item: Record<string, unknown> | null | undefined): string {
  return String(getItemId(item as { id?: unknown }) || '').trim();
}
