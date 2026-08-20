import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { recruitMatchHistoryStableId } from './gujikMatchHelpers';
import {
  filterOutDeletedJobs,
  unmarkJobDeletedLocally,
} from './gujikDeletedJobs';
import { unmarkGujikMatchHistoryCancelled } from './gujikCancelledMatchHistory';

const TERMINAL_MH_STATUSES = new Set(['매칭취소', '취소']);

/** 서버·SSE 가 내려준 진행 중 MH — 취소 당시 blocklist 에 남은 stable id 를 풀어 재신청 건을 표시 */
export function isRestorableGujikMatchHistoryRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || row.isMatchHistory !== true) return false;
  const st = String(row.status || '').trim();
  if (TERMINAL_MH_STATUSES.has(st)) return false;
  if (row.matchLost === true && st === '매칭실패') return false;
  return (
    Number(row.matchedAt || 0) > 0 ||
    !!String(row.matchOriginId || '').trim() ||
    st === '구직매칭진행' ||
    st === '구직매칭진행' ||
    st === '일당매칭진행' ||
    st === '아르바이트매칭진행' ||
    st === '확정대기' ||
    st === '매칭중' ||
    st === '일정협의중' ||
    st === '매칭확정' ||
    st === '매칭완료'
  );
}

export function restoreGujikMatchHistoryListingVisibility(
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
  unmarkGujikMatchHistoryCancelled(row);
}

/** 매칭내역 목록 — 재매칭(active MH)이 blocklist 에 가려지지 않도록 복구 후 필터 */
export function filterOutDeletedGujikJobsPreservingReappliedMatchHistory<
  T extends Record<string, unknown>,
>(rows: T[]): T[] {
  for (const row of rows) {
    if (isRestorableGujikMatchHistoryRow(row)) {
      restoreGujikMatchHistoryListingVisibility(row);
    }
  }
  return filterOutDeletedJobs(rows);
}
