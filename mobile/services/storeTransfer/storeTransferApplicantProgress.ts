/**
 * 부동산 — 신청자 본인 진행 중 매칭 행 조회
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { isActiveProgressMatchRow } from '../progress/progressMatchTabDateFilter';
import {
  isStoreTransferMatchHistoryApplicant,
  isStoreTransferMatchHistoryRow,
} from './storeTransferMatchHelpers';

export function findApplicantStoreTransferProgressRow(
  matchRows: ReadonlyArray<Record<string, unknown>>,
  listingId: string | number | null | undefined,
  viewer: { userName: string; authUserId?: string },
): Record<string, unknown> | null {
  const oid = String(listingId ?? '').trim();
  if (!oid) return null;
  for (const row of matchRows) {
    if (!isStoreTransferMatchHistoryRow(row)) continue;
    if (String((row as { matchOriginId?: string }).matchOriginId || '').trim() !== oid) {
      continue;
    }
    if (!isActiveProgressMatchRow(row)) continue;
    if (!isStoreTransferMatchHistoryApplicant(row, viewer)) continue;
    return row;
  }
  return null;
}

export function resolveStoreTransferMatchHistoryId(row: Record<string, unknown> | null | undefined): string {
  return String(getItemId(row as { id?: unknown }) || '').trim();
}
