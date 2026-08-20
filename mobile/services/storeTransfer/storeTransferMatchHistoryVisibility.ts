import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  filterOutDeletedJobs,
  unmarkJobDeletedLocally,
} from './storeTransferDeletedJobs';

const TERMINAL_MH_STATUSES = new Set(['매칭취소', '취소']);

function storeMatchHistoryStableId(
  originId: string,
  requesterUserId: string,
  requesterName: string,
): string {
  const oid = String(originId || '').trim();
  const uid = String(requesterUserId || '').trim();
  const name = String(requesterName || '').trim();
  if (!oid) return '';
  return uid ? `${oid}::${uid}` : name ? `${oid}::${name}` : '';
}

function isRestorableStoreMatchHistoryRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  const st = String(row.status || '').trim();
  if (TERMINAL_MH_STATUSES.has(st)) return false;
  if (row.matchLost === true && st === '매칭실패') return false;
  return (
    Number(row.matchedAt || 0) > 0 ||
    !!String(row.matchOriginId || '').trim() ||
    st === '매칭중' ||
    st === '일정협의중' ||
    st === '매칭확정' ||
    st === '진행완료' ||
    st === '최종완료' ||
    st === '매칭완료'
  );
}

function restoreStoreMatchHistoryListingVisibility(
  row: Record<string, unknown> | null | undefined,
): void {
  if (!row || row.isMatchHistory !== true) return;
  const id = String(getItemId(row)).trim();
  if (id) unmarkJobDeletedLocally(id);
  const oid = String(row.matchOriginId || '').trim();
  const reqUid = String(row.matchRequesterUserId || '').trim();
  const reqName = String(
    row.matchRequesterName ||
      (row.matchedPartner as { name?: string } | undefined)?.name ||
      '',
  ).trim();
  const stable = storeMatchHistoryStableId(oid, reqUid, reqName);
  if (stable) unmarkJobDeletedLocally(stable);
}

export function filterOutDeletedStoreJobsPreservingReappliedMatchHistory<
  T extends Record<string, unknown>,
>(rows: T[]): T[] {
  for (const row of rows) {
    if (isRestorableStoreMatchHistoryRow(row)) {
      restoreStoreMatchHistoryListingVisibility(row);
    }
  }
  return filterOutDeletedJobs(rows);
}
