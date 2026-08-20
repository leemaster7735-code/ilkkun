/**
 * 일당 매칭 — 상태·화면 제목 (dailyUiCanonical 전용).
 */
import { isRecruitJobMatchHistoryRow } from './dailyMatchHelpers';
import {
  DAILY_MATCH_PROGRESS_STATUS,
  DAILY_STATUS,
  DAILY_MATCH_PROGRESS_STATUS_SET,
  DAILY_CANCELLED_STATUSES,
  dailyMatchProgressStatus,
  isDailyMatchPendingStatus,
} from './dailyUiCanonical';

export { dailyMatchProgressStatus };

export type DailyProgressStep = '등록' | '신청' | '확인중' | '매칭확정' | '최종확정';

export const LEGACY_DAILY_MATCH_PENDING_STATUS = DAILY_STATUS.LEGACY_PENDING;
export const LEGACY_RECRUIT_MATCH_PENDING_STATUS = LEGACY_DAILY_MATCH_PENDING_STATUS;

export function dailyMatchProgressPageHeading(): string {
  return dailyMatchProgressStatus();
}

export function isDailyMatchPendingStatusForFilter(status: unknown): boolean {
  return isDailyMatchPendingStatus(status);
}

export function normalizeDailyMatchPendingStatus(
  row: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecruitJobMatchHistoryRow(row)) return row;
  const st = String(row.status || '').trim();
  if (!isDailyMatchPendingStatus(st) && !DAILY_MATCH_PROGRESS_STATUS_SET.has(st)) {
    return row;
  }
  const next = dailyMatchProgressStatus();
  if (st === next) return row;
  return { ...row, status: next };
}

export function isDailyMatchOwnerAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchRegistrantAckAt || '').trim());
}

/** 일당 V2 — 신청자 매칭확정 (등록자 일정 후) */
export function isDailyMatchApplicantAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchApplicantAckAt || '').trim());
}

/** 일당 V2 — 등록자 면접·출근 일정 노출 */
export function isDailyMatchOwnerScheduled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerScheduleAt || '').trim());
}

/** 일당 V2 — 등록자 일정 재확인 */
export function isDailyMatchOwnerReviewConfirmed(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerReviewConfirmAt || '').trim());
}

function isDailyMenuMatchRow(row: Record<string, unknown>): boolean {
  const page = String(row.matchSourcePage || row.page || row.category || '').trim();
  return page === '일당';
}

export function isDailyMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  return (
    st === DAILY_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === DAILY_STATUS.GUIN_CONFIRMED ||
    Boolean(String(row.matchCompletedAt || '').trim())
  );
}

export function isDailyMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isDailyMatchFullyComplete(row);
}

export function showDailyMatchFinalizeStamp(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isDailyMatchFullyComplete(row);
}

export function resolveDailyFinalizeStampLabel(): string {
  return '최종확정';
}

export function resolveDailyApplicantFinalizeButtonLabel(): string {
  return DAILY_STATUS.GUIN_CONFIRMED;
}

export function resolveDailyProgressStep(
  row: Record<string, unknown> | null | undefined,
): DailyProgressStep {
  if (!row) return '등록';
  if (isDailyMatchFullyComplete(row)) return '최종확정';
  if (row.isMatchHistory !== true) return '등록';

  if (isDailyMenuMatchRow(row)) {
    if (isDailyMatchOwnerReviewConfirmed(row)) return '최종확정';
    if (isDailyMatchApplicantAcked(row) || isDailyMatchOwnerScheduled(row)) {
      return '매칭확정';
    }
    const st = String(row.status || '').trim();
    if (DAILY_CANCELLED_STATUSES.has(st) || st === DAILY_STATUS.FAILED) return '신청';
    if (
      String(row.matchRequesterUserId || '').trim() ||
      String(row.matchedAt || '').trim()
    ) {
      return '확인중';
    }
    return '신청';
  }

  if (isDailyMatchOwnerAcked(row)) return '최종확정';
  const st = String(row.status || '').trim();
  if (DAILY_CANCELLED_STATUSES.has(st) || st === DAILY_STATUS.FAILED) return '신청';
  if (
    isDailyMatchPendingStatus(st) ||
    st === DAILY_STATUS.ORIGIN_MATCHING ||
    st === DAILY_STATUS.ORIGIN_SCHEDULE ||
    st === DAILY_STATUS.ORIGIN_CONFIRMED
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

export const normalizeRecruitMatchPendingStatus = normalizeDailyMatchPendingStatus;
export const isRecruitMatchPendingStatusForFilter = isDailyMatchPendingStatusForFilter;
export const isRecruitMatchOwnerAcked = isDailyMatchOwnerAcked;
export const isRecruitMatchApplicantAcked = isDailyMatchApplicantAcked;
export const isRecruitMatchOwnerScheduled = isDailyMatchOwnerScheduled;
export const isRecruitMatchOwnerReviewConfirmed = isDailyMatchOwnerReviewConfirmed;
export const isRecruitMatchFullyComplete = isDailyMatchFullyComplete;
export const isRecruitMatchCancelDisabled = isDailyMatchCancelDisabled;
export const showRecruitMatchFinalizeStamp = showDailyMatchFinalizeStamp;
export const resolveRecruitFinalizeStampLabel = resolveDailyFinalizeStampLabel;
export const resolveRecruitApplicantFinalizeButtonLabel = resolveDailyApplicantFinalizeButtonLabel;
export const resolveRecruitProgressStep = resolveDailyProgressStep;
export const recruitMatchProgressPageHeading = dailyMatchProgressPageHeading;

export { isDailyMatchPendingStatus as isRecruitMatchPendingStatus } from './dailyUiCanonical';
export type RecruitProgressStep = DailyProgressStep;

export function resolveRecruitMatchMenuKey(): '일당' {
  return '일당';
}
