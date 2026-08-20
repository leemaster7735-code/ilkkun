/**
 * 구직 매칭 — 상태·화면 제목 (gujikUiCanonical 전용).
 */
import { isRecruitJobMatchHistoryRow } from './gujikMatchHelpers';
import {
  SEEKER_MATCH_PROGRESS_STATUS,
  SEEKER_STATUS,
  SEEKER_MATCH_PROGRESS_STATUS_SET,
  SEEKER_CANCELLED_STATUSES,
  gujikMatchProgressStatus,
  isGujikMatchPendingStatus,
} from './gujikUiCanonical';

export { gujikMatchProgressStatus };

export type GujikProgressStep = '등록' | '신청' | '확인중' | '매칭확정' | '최종확정';

export const LEGACY_SEEKER_MATCH_PENDING_STATUS = SEEKER_STATUS.LEGACY_PENDING;
export const LEGACY_RECRUIT_MATCH_PENDING_STATUS = LEGACY_SEEKER_MATCH_PENDING_STATUS;

export function gujikMatchProgressPageHeading(): string {
  return gujikMatchProgressStatus();
}

export function isGujikMatchPendingStatusForFilter(status: unknown): boolean {
  return isGujikMatchPendingStatus(status);
}

export function normalizeGujikMatchPendingStatus(
  row: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecruitJobMatchHistoryRow(row)) return row;
  const st = String(row.status || '').trim();
  if (!isGujikMatchPendingStatus(st) && !SEEKER_MATCH_PROGRESS_STATUS_SET.has(st)) {
    return row;
  }
  const next = gujikMatchProgressStatus();
  if (st === next) return row;
  return { ...row, status: next };
}

export function isGujikMatchOwnerAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchRegistrantAckAt || '').trim());
}

/** 구직 V2 — 신청자 매칭확정 (등록자 일정 후) */
export function isGujikMatchApplicantAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchApplicantAckAt || '').trim());
}

/** 구직 V2 — 등록자 면접·출근 일정 노출 */
export function isGujikMatchOwnerScheduled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerScheduleAt || '').trim());
}

/** 구직 V2 — 등록자 일정 재확인 */
export function isGujikMatchOwnerReviewConfirmed(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerReviewConfirmAt || '').trim());
}

function isGujikMenuMatchRow(row: Record<string, unknown>): boolean {
  const page = String(row.matchSourcePage || row.page || row.category || '').trim();
  return page === '구직';
}

export function isGujikMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  return (
    st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === SEEKER_STATUS.GUIN_CONFIRMED ||
    Boolean(String(row.matchCompletedAt || '').trim())
  );
}

export function isGujikMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isGujikMatchFullyComplete(row);
}

export function showGujikMatchFinalizeStamp(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isGujikMatchFullyComplete(row);
}

export function resolveGujikFinalizeStampLabel(): string {
  return '최종확정';
}

export function resolveGujikApplicantFinalizeButtonLabel(): string {
  return SEEKER_STATUS.GUIN_CONFIRMED;
}

export function resolveGujikProgressStep(
  row: Record<string, unknown> | null | undefined,
): GujikProgressStep {
  if (!row) return '등록';
  if (isGujikMatchFullyComplete(row)) return '최종확정';
  if (row.isMatchHistory !== true) return '등록';

  if (isGujikMenuMatchRow(row)) {
    if (isGujikMatchOwnerReviewConfirmed(row)) return '최종확정';
    if (isGujikMatchApplicantAcked(row) || isGujikMatchOwnerScheduled(row)) {
      return '매칭확정';
    }
    const st = String(row.status || '').trim();
    if (SEEKER_CANCELLED_STATUSES.has(st) || st === SEEKER_STATUS.FAILED) return '신청';
    if (
      String(row.matchRequesterUserId || '').trim() ||
      String(row.matchedAt || '').trim()
    ) {
      return '확인중';
    }
    return '신청';
  }

  if (isGujikMatchOwnerAcked(row)) return '최종확정';
  const st = String(row.status || '').trim();
  if (SEEKER_CANCELLED_STATUSES.has(st) || st === SEEKER_STATUS.FAILED) return '신청';
  if (
    isGujikMatchPendingStatus(st) ||
    st === SEEKER_STATUS.ORIGIN_MATCHING ||
    st === SEEKER_STATUS.ORIGIN_SCHEDULE ||
    st === SEEKER_STATUS.ORIGIN_CONFIRMED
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

export const normalizeRecruitMatchPendingStatus = normalizeGujikMatchPendingStatus;
export const isRecruitMatchPendingStatusForFilter = isGujikMatchPendingStatusForFilter;
export const isRecruitMatchOwnerAcked = isGujikMatchOwnerAcked;
export const isRecruitMatchApplicantAcked = isGujikMatchApplicantAcked;
export const isRecruitMatchOwnerScheduled = isGujikMatchOwnerScheduled;
export const isRecruitMatchOwnerReviewConfirmed = isGujikMatchOwnerReviewConfirmed;
export const isRecruitMatchFullyComplete = isGujikMatchFullyComplete;
export const isRecruitMatchCancelDisabled = isGujikMatchCancelDisabled;
export const showRecruitMatchFinalizeStamp = showGujikMatchFinalizeStamp;
export const resolveRecruitFinalizeStampLabel = resolveGujikFinalizeStampLabel;
export const resolveRecruitApplicantFinalizeButtonLabel = resolveGujikApplicantFinalizeButtonLabel;
export const resolveRecruitProgressStep = resolveGujikProgressStep;
export const recruitMatchProgressPageHeading = gujikMatchProgressPageHeading;

export { isGujikMatchPendingStatus as isRecruitMatchPendingStatus } from './gujikUiCanonical';
export type RecruitProgressStep = GujikProgressStep;

export function resolveRecruitMatchMenuKey(): '구직' {
  return '구직';
}
