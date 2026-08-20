import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { recruitMatchHistoryStableId } from './guinMhRows';
import {
  filterOutDeletedJobs,
  unmarkJobDeletedLocally,
} from './guinDeletedJobs';
import { unmarkGuinMatchHistoryCancelled } from './guinCancelledMatchHistory';
import { GUIN_STATUS } from './guinUiCanonical';

const TERMINAL_MH_STATUSES = new Set([
  GUIN_STATUS.CANCELLED,
  GUIN_STATUS.CANCELLED_SHORT,
]);

/** 서버·SSE 가 내려준 진행 중 MH — 취소 당시 blocklist 에 남은 stable id 를 풀어 재신청 건을 표시 */
export function isRestorableGuinMatchHistoryRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  const st = String(row.status || '').trim();
  if (TERMINAL_MH_STATUSES.has(st)) return false;
  if (row.matchLost === true && st === GUIN_STATUS.FAILED) return false;
  if (row.matchQuotaClosed === true || st === '마감') return true;
  return (
    Number(row.matchedAt || 0) > 0 ||
    !!String(row.matchOriginId || '').trim() ||
    st === GUIN_STATUS.MH_GUIN_PROGRESS ||
    st === GUIN_STATUS.MH_SEEKER_PROGRESS ||
    st === GUIN_STATUS.MH_DAILY_PROGRESS ||
    st === GUIN_STATUS.MH_ALBA_PROGRESS ||
    st === GUIN_STATUS.LEGACY_PENDING ||
    st === GUIN_STATUS.ORIGIN_MATCHING ||
    st === GUIN_STATUS.ORIGIN_SCHEDULE ||
    st === GUIN_STATUS.ORIGIN_CONFIRMED ||
    st === GUIN_STATUS.ORIGIN_MATCH_COMPLETE
  );
}

export function restoreGuinMatchHistoryListingVisibility(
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
  if (oid && (reqUid || reqName)) {
    unmarkJobDeletedLocally(recruitMatchHistoryStableId(oid, reqUid, reqName));
  }
  unmarkGuinMatchHistoryCancelled(row);
}

/** 매칭내역 목록 — 재매칭(active MH)이 blocklist 에 가려지지 않도록 복구 후 필터 */
export function filterOutDeletedGuinJobsPreservingReappliedMatchHistory<
  T extends Record<string, unknown>,
>(rows: T[]): T[] {
  for (const row of rows) {
    if (isRestorableGuinMatchHistoryRow(row)) {
      restoreGuinMatchHistoryListingVisibility(row);
    }
  }
  return filterOutDeletedJobs(rows);
}
