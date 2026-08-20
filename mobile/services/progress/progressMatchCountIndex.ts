import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { isActiveProgressMatchRow } from './progressMatchTabDateFilter';

export type ProgressMatchCountIndex = Map<string, number>;

/** 원글 id → 진행 중(취소·완료 제외) 매칭 건수 — 부동산·상품판매 목록 테두리용 */
export function buildProgressMatchCountIndex(
  matchRows: ReadonlyArray<Record<string, unknown>>,
  isMatchRow: (row: Record<string, unknown>) => boolean,
): ProgressMatchCountIndex {
  const index = new Map<string, number>();
  for (const row of matchRows) {
    if (!isMatchRow(row)) continue;
    if (!isActiveProgressMatchRow(row)) continue;
    const oid = String((row as { matchOriginId?: string }).matchOriginId || '').trim();
    if (!oid) continue;
    index.set(oid, (index.get(oid) || 0) + 1);
  }
  return index;
}

export function progressMatchCountForListing(
  index: ProgressMatchCountIndex | null | undefined,
  listing: Record<string, unknown> | null | undefined,
): number {
  const id = String(getItemId(listing as { id?: unknown }) || '').trim();
  if (!id || !index) return 0;
  return index.get(id) || 0;
}
