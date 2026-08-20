/**
 * 구인 매칭 — 상태·화면 제목 (guinUiCanonical 전용).
 */
import { isRecruitJobMatchHistoryRow } from './guinMhRows';
import {
  GUIN_MATCH_PROGRESS_STATUS,
  GUIN_STATUS,
  GUIN_MATCH_PROGRESS_STATUS_SET,
  GUIN_CANCELLED_STATUSES,
  guinMatchProgressStatus,
  isGuinMatchPendingStatus,
} from './guinUiCanonical';

export { guinMatchProgressStatus };

export type GuinProgressStep = '등록' | '신청' | '확인중' | '매칭확정' | '최종확정';

export const LEGACY_GUIN_MATCH_PENDING_STATUS = GUIN_STATUS.LEGACY_PENDING;
export const LEGACY_RECRUIT_MATCH_PENDING_STATUS = LEGACY_GUIN_MATCH_PENDING_STATUS;

export function guinMatchProgressPageHeading(): string {
  return guinMatchProgressStatus();
}

export function isGuinMatchPendingStatusForFilter(status: unknown): boolean {
  return isGuinMatchPendingStatus(status);
}

export function normalizeGuinMatchPendingStatus(
  row: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecruitJobMatchHistoryRow(row)) return row;
  const st = String(row.status || '').trim();
  if (!isGuinMatchPendingStatus(st) && !GUIN_MATCH_PROGRESS_STATUS_SET.has(st)) {
    return row;
  }
  const next = guinMatchProgressStatus();
  if (st === next) return row;
  return { ...row, status: next };
}

export function isGuinMatchOwnerAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchRegistrantAckAt || '').trim());
}

/** 구인 V2 — 신청자 매칭확정 (등록자 일정 후) */
export function isGuinMatchApplicantAcked(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchApplicantAckAt || '').trim());
}

/** 구인 V2 — 등록자 면접·출근 일정 노출 */
export function isGuinMatchOwnerScheduled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerScheduleAt || '').trim());
}

/** 구인 V2 — 등록자 일정 재확인·신청자 매칭확정 전 */
export function isGuinMatchOwnerReviewConfirmed(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  return Boolean(String(row.matchOwnerReviewConfirmAt || '').trim());
}

function isGuinMenuMatchRow(row: Record<string, unknown>): boolean {
  const page = String(row.matchSourcePage || row.page || row.category || '').trim();
  return page === '구인';
}

export function isGuinMatchFullyComplete(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row) return false;
  const st = String(row.status || '').trim();
  return (
    st === GUIN_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === GUIN_STATUS.GUIN_CONFIRMED ||
    Boolean(String(row.matchCompletedAt || '').trim())
  );
}

export function isGuinMatchCancelDisabled(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isGuinMatchFullyComplete(row);
}

export function showGuinMatchFinalizeStamp(
  row: Record<string, unknown> | null | undefined,
): boolean {
  return isGuinMatchFullyComplete(row);
}

export function resolveGuinFinalizeStampLabel(): string {
  return '최종확정';
}

export function resolveGuinApplicantFinalizeButtonLabel(): string {
  return GUIN_STATUS.GUIN_CONFIRMED;
}

export function resolveGuinProgressStep(
  row: Record<string, unknown> | null | undefined,
): GuinProgressStep {
  if (!row) return '등록';
  if (isGuinMatchFullyComplete(row)) return '최종확정';
  if (row.isMatchHistory !== true) return '등록';

  if (isGuinMenuMatchRow(row)) {
    if (isGuinMatchOwnerReviewConfirmed(row)) return '최종확정';
    if (isGuinMatchApplicantAcked(row) || isGuinMatchOwnerScheduled(row)) {
      return '매칭확정';
    }
    const st = String(row.status || '').trim();
    if (GUIN_CANCELLED_STATUSES.has(st) || st === GUIN_STATUS.FAILED) return '신청';
    if (
      String(row.matchRequesterUserId || '').trim() ||
      String(row.matchedAt || '').trim()
    ) {
      return '확인중';
    }
    return '신청';
  }

  if (isGuinMatchOwnerAcked(row)) return '최종확정';
  const st = String(row.status || '').trim();
  if (GUIN_CANCELLED_STATUSES.has(st) || st === GUIN_STATUS.FAILED) return '신청';
  if (
    isGuinMatchPendingStatus(st) ||
    st === GUIN_STATUS.ORIGIN_MATCHING ||
    st === GUIN_STATUS.ORIGIN_SCHEDULE ||
    st === GUIN_STATUS.ORIGIN_CONFIRMED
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

export const normalizeRecruitMatchPendingStatus = normalizeGuinMatchPendingStatus;
export const isRecruitMatchPendingStatusForFilter = isGuinMatchPendingStatusForFilter;
export const isRecruitMatchOwnerAcked = isGuinMatchOwnerAcked;
export const isRecruitMatchApplicantAcked = isGuinMatchApplicantAcked;
export const isRecruitMatchOwnerScheduled = isGuinMatchOwnerScheduled;
export const isRecruitMatchOwnerReviewConfirmed = isGuinMatchOwnerReviewConfirmed;
export const isRecruitMatchFullyComplete = isGuinMatchFullyComplete;
export const isRecruitMatchCancelDisabled = isGuinMatchCancelDisabled;
export const showRecruitMatchFinalizeStamp = showGuinMatchFinalizeStamp;
export const resolveRecruitFinalizeStampLabel = resolveGuinFinalizeStampLabel;
export const resolveRecruitApplicantFinalizeButtonLabel = resolveGuinApplicantFinalizeButtonLabel;
export const resolveRecruitProgressStep = resolveGuinProgressStep;
export const recruitMatchProgressPageHeading = guinMatchProgressPageHeading;

export { isGuinMatchPendingStatus as isRecruitMatchPendingStatus } from './guinUiCanonical';
export type RecruitProgressStep = GuinProgressStep;

export function resolveRecruitMatchMenuKey(): '구인' {
  return '구인';
}
