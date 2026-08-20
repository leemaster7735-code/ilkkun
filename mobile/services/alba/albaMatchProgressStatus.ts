/**
 * 아르바이트 매칭 — 상태·화면 제목 (albaUiCanonical 전용).
 */
import { isRecruitJobMatchHistoryRow } from './albaMatchHelpers';
import {
  ALBA_MATCH_PROGRESS_STATUS,
  ALBA_STATUS,
  ALBA_MATCH_PROGRESS_STATUS_SET,
  ALBA_CANCELLED_STATUSES,
  albaMatchProgressStatus,
  isAlbaMatchPendingStatus,
} from './albaUiCanonical';

export { albaMatchProgressStatus };

export type AlbaProgressStep = '등록' | '신청' | '확인중' | '매칭확정' | '최종확정';

export const LEGACY_ALBA_MATCH_PENDING_STATUS = ALBA_STATUS.LEGACY_PENDING;
export const LEGACY_RECRUIT_MATCH_PENDING_STATUS = LEGACY_ALBA_MATCH_PENDING_STATUS;

export function albaMatchProgressPageHeading(): string {
  return albaMatchProgressStatus();
}

export function isAlbaMatchPendingStatusForFilter(status: unknown): boolean {
  return isAlbaMatchPendingStatus(status);
}

export function normalizeAlbaMatchPendingStatus(
  row: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecruitJobMatchHistoryRow(row)) return row;
  const st = String(row.status || '').trim();
  if (!isAlbaMatchPendingStatus(st) && !ALBA_MATCH_PROGRESS_STATUS_SET.has(st)) {
    return row;
  }
  const next = albaMatchProgressStatus();
  if (st === next) return row;
  return { ...row, status: next };
}

export function isAlbaMatchOwnerAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchRegistrantAckAt || '').trim());
}

/** 아르바이트 V2 — 신청자 매칭확정 (등록자 일정 후) */
export function isAlbaMatchApplicantAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchApplicantAckAt || '').trim());
}

/** 아르바이트 V2 — 등록자 면접·출근 일정 노출 */
export function isAlbaMatchOwnerScheduled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerScheduleAt || '').trim());
}

/** 아르바이트 V2 — 등록자 일정 재확인 */
export function isAlbaMatchOwnerReviewConfirmed(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerReviewConfirmAt || '').trim());
}

function isAlbaMenuMatchRow(row: Record<string, unknown>): boolean {
  const page = String(row.matchSourcePage || row.page || row.category || '').trim();
  return page === '아르바이트';
}

export function isAlbaMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  return (
    st === ALBA_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === ALBA_STATUS.GUIN_CONFIRMED ||
    Boolean(String(row.matchCompletedAt || '').trim())
  );
}

export function isAlbaMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isAlbaMatchFullyComplete(row);
}

export function showAlbaMatchFinalizeStamp(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isAlbaMatchFullyComplete(row);
}

export function resolveAlbaFinalizeStampLabel(): string {
  return '최종확정';
}

export function resolveAlbaApplicantFinalizeButtonLabel(): string {
  return ALBA_STATUS.GUIN_CONFIRMED;
}

export function resolveAlbaProgressStep(
  row: Record<string, unknown> | null | undefined,
): AlbaProgressStep {
  if (!row) return '등록';
  if (isAlbaMatchFullyComplete(row)) return '최종확정';
  if (row.isMatchHistory !== true) return '등록';

  if (isAlbaMenuMatchRow(row)) {
    if (isAlbaMatchOwnerReviewConfirmed(row)) return '최종확정';
    if (isAlbaMatchApplicantAcked(row) || isAlbaMatchOwnerScheduled(row)) {
      return '매칭확정';
    }
    const st = String(row.status || '').trim();
    if (ALBA_CANCELLED_STATUSES.has(st) || st === ALBA_STATUS.FAILED) return '신청';
    if (
      String(row.matchRequesterUserId || '').trim() ||
      String(row.matchedAt || '').trim()
    ) {
      return '확인중';
    }
    return '신청';
  }

  if (isAlbaMatchOwnerAcked(row)) return '최종확정';
  const st = String(row.status || '').trim();
  if (ALBA_CANCELLED_STATUSES.has(st) || st === ALBA_STATUS.FAILED) return '신청';
  if (
    isAlbaMatchPendingStatus(st) ||
    st === ALBA_STATUS.ORIGIN_MATCHING ||
    st === ALBA_STATUS.ORIGIN_SCHEDULE ||
    st === ALBA_STATUS.ORIGIN_CONFIRMED
  ) {
    return '확인중';
  }
  if (
    String(row.matchRequesterUserId || '').trim() ||
    String(row.matchRequesterName || '').trim()
  ) {
    return '확인중';
  }
  return '신청';
}

export const normalizeRecruitMatchPendingStatus = normalizeAlbaMatchPendingStatus;
export const isRecruitMatchPendingStatusForFilter = isAlbaMatchPendingStatusForFilter;
export const isRecruitMatchOwnerAcked = isAlbaMatchOwnerAcked;
export const isRecruitMatchApplicantAcked = isAlbaMatchApplicantAcked;
export const isRecruitMatchOwnerScheduled = isAlbaMatchOwnerScheduled;
export const isRecruitMatchOwnerReviewConfirmed = isAlbaMatchOwnerReviewConfirmed;
export const isRecruitMatchFullyComplete = isAlbaMatchFullyComplete;
export const isRecruitMatchCancelDisabled = isAlbaMatchCancelDisabled;
export const showRecruitMatchFinalizeStamp = showAlbaMatchFinalizeStamp;
export const resolveRecruitFinalizeStampLabel = resolveAlbaFinalizeStampLabel;
export const resolveRecruitApplicantFinalizeButtonLabel = resolveAlbaApplicantFinalizeButtonLabel;
export const resolveRecruitProgressStep = resolveAlbaProgressStep;
export const recruitMatchProgressPageHeading = albaMatchProgressPageHeading;

export { isAlbaMatchPendingStatus as isRecruitMatchPendingStatus } from './albaUiCanonical';
export type RecruitProgressStep = AlbaProgressStep;

export function resolveRecruitMatchMenuKey(): '아르바이트' {
  return '아르바이트';
}
