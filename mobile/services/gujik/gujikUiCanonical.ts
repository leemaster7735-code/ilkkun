/**
 * 구직 전용 UI·DB status 어휘 — 다른 메뉴·@ilkkun/api recruitUiCanonical import 금지.
 */
export const SEEKER_PAGE = '구직' as const;
export const SEEKER_PAGE_TITLE = {
  SEEKER: '구직',
  SEEKER_DETAIL: '구직상세',
} as const;
export const SEEKER_MATCH_TAB_TITLE = '구직' as const;
export const SEEKER_MH_PAGE_TITLE = '구직매칭' as const;

export const GUJIK_MATCH_DETAIL_PAGE_TITLE = {
  OWNER: '구직 매칭신청확인',
  APPLICANT: '구직 매칭신청확인',
} as const;

export function resolveGujikMatchDetailPageTitle(
  role: 'owner' | 'applicant' | null | undefined,
): string {
  if (role === 'owner') return GUJIK_MATCH_DETAIL_PAGE_TITLE.OWNER;
  if (role === 'applicant') return GUJIK_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
  return GUJIK_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
}

export const SEEKER_STATUS = {
  ORIGIN_GUIN_IDLE: '구인중',
  ORIGIN_SEEKER_IDLE: '구직중',
  ORIGIN_MATCHING: '매칭중',
  ORIGIN_MATCH_COMPLETE: '매칭완료',
  ORIGIN_SCHEDULE: '일정협의중',
  ORIGIN_CONFIRMED: '매칭확정',
  GUIN_CONFIRMED: '매칭확정',
  MH_GUIN_PROGRESS: '구인매칭진행',
  MH_SEEKER_PROGRESS: '구직매칭진행',
  MH_DAILY_PROGRESS: '일당매칭진행',
  MH_ALBA_PROGRESS: '아르바이트매칭진행',
  LEGACY_PENDING: '확정대기',
  CANCELLED: '매칭취소',
  CANCELLED_SHORT: '취소',
  FAILED: '매칭실패',
} as const;

export const SEEKER_MATCH_PROGRESS_STATUS = '구직매칭진행' as const;
export const SEEKER_MATCH_PROGRESS_STATUS_SET = new Set<string>([
  SEEKER_MATCH_PROGRESS_STATUS,
]);

export const SEEKER_PENDING_APPLICATION_STATUSES = new Set<string>([
  SEEKER_STATUS.LEGACY_PENDING,
  SEEKER_STATUS.MH_GUIN_PROGRESS,
  SEEKER_STATUS.MH_SEEKER_PROGRESS,
  SEEKER_STATUS.MH_DAILY_PROGRESS,
  SEEKER_STATUS.MH_ALBA_PROGRESS,
  SEEKER_STATUS.ORIGIN_MATCHING,
  SEEKER_STATUS.ORIGIN_SCHEDULE,
  SEEKER_STATUS.ORIGIN_CONFIRMED,
]);

export const SEEKER_LIVE_MATCH_ACTIVE_STATUSES = new Set<string>([
  SEEKER_STATUS.ORIGIN_MATCHING,
  SEEKER_STATUS.LEGACY_PENDING,
  SEEKER_STATUS.MH_GUIN_PROGRESS,
  SEEKER_STATUS.MH_SEEKER_PROGRESS,
  SEEKER_STATUS.MH_DAILY_PROGRESS,
  SEEKER_STATUS.MH_ALBA_PROGRESS,
  SEEKER_STATUS.ORIGIN_SCHEDULE,
  SEEKER_STATUS.ORIGIN_CONFIRMED,
]);

export const SEEKER_CANCELLED_STATUSES = new Set<string>([
  SEEKER_STATUS.CANCELLED,
  SEEKER_STATUS.CANCELLED_SHORT,
]);

export function isGujikMatchPendingStatus(status: unknown): boolean {
  const s = String(status ?? '').trim();
  return s === SEEKER_STATUS.LEGACY_PENDING || s === SEEKER_MATCH_PROGRESS_STATUS;
}

export function gujikMatchProgressStatus(): string {
  return SEEKER_MATCH_PROGRESS_STATUS;
}

export function recruitOriginIdleStatusForJobType(jobType: string | null | undefined): string {
  return String(jobType || '').trim() === 'seeker'
    ? SEEKER_STATUS.ORIGIN_SEEKER_IDLE
    : SEEKER_STATUS.ORIGIN_GUIN_IDLE;
}

/** @deprecated 구직 전용 — guinMatchHelpers 호환 */
export const RECRUIT_DB_STATUS = SEEKER_STATUS;
export const isRecruitMatchPendingStatus = isGujikMatchPendingStatus;
export const SEEKER_STATUS_ALIAS = SEEKER_STATUS;
