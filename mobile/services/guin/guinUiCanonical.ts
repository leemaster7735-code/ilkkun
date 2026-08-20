/**
 * 구인 전용 UI·DB status 어휘 — 다른 메뉴·@ilkkun/api recruitUiCanonical import 금지.
 */
export const GUIN_PAGE = '구인' as const;
export const GUIN_PAGE_TITLE = {
  GUIN: '구인',
  GUIN_DETAIL: '구인상세',
} as const;
export const GUIN_MATCH_TAB_TITLE = '구인' as const;
export const GUIN_MH_PAGE_TITLE = '구인매칭' as const;

/** 구인매칭 탭 — 매칭 상세 화면 제목(등록자·신청자 분리) */
export const GUIN_MATCH_DETAIL_PAGE_TITLE = {
  OWNER: '구인매칭신청',
  APPLICANT: '구직매칭신청',
} as const;

export function resolveGuinMatchDetailPageTitle(
  role: 'owner' | 'applicant' | null | undefined,
): string {
  if (role === 'owner') return GUIN_MATCH_DETAIL_PAGE_TITLE.OWNER;
  if (role === 'applicant') return GUIN_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
  return GUIN_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
}

export const GUIN_STATUS = {
  ORIGIN_GUIN_IDLE: '구인중',
  ORIGIN_SEEKER_IDLE: '대기중',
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

export const GUIN_MATCH_PROGRESS_STATUS = '구인매칭진행' as const;
export const GUIN_MATCH_PROGRESS_STATUS_SET = new Set<string>([
  GUIN_MATCH_PROGRESS_STATUS,
]);

export const GUIN_PENDING_APPLICATION_STATUSES = new Set<string>([
  GUIN_STATUS.LEGACY_PENDING,
  GUIN_STATUS.MH_GUIN_PROGRESS,
  GUIN_STATUS.MH_SEEKER_PROGRESS,
  GUIN_STATUS.MH_DAILY_PROGRESS,
  GUIN_STATUS.MH_ALBA_PROGRESS,
  GUIN_STATUS.ORIGIN_MATCHING,
  GUIN_STATUS.ORIGIN_SCHEDULE,
  GUIN_STATUS.ORIGIN_CONFIRMED,
]);

export const GUIN_LIVE_MATCH_ACTIVE_STATUSES = new Set<string>([
  GUIN_STATUS.ORIGIN_MATCHING,
  GUIN_STATUS.LEGACY_PENDING,
  GUIN_STATUS.MH_GUIN_PROGRESS,
  GUIN_STATUS.MH_SEEKER_PROGRESS,
  GUIN_STATUS.MH_DAILY_PROGRESS,
  GUIN_STATUS.MH_ALBA_PROGRESS,
  GUIN_STATUS.ORIGIN_SCHEDULE,
  GUIN_STATUS.ORIGIN_CONFIRMED,
]);

export const GUIN_CANCELLED_STATUSES = new Set<string>([
  GUIN_STATUS.CANCELLED,
  GUIN_STATUS.CANCELLED_SHORT,
]);

export function isGuinMatchPendingStatus(status: unknown): boolean {
  const s = String(status ?? '').trim();
  return s === GUIN_STATUS.LEGACY_PENDING || s === GUIN_MATCH_PROGRESS_STATUS;
}

export function guinMatchProgressStatus(): string {
  return GUIN_MATCH_PROGRESS_STATUS;
}

export function recruitOriginIdleStatusForJobType(jobType: string | null | undefined): string {
  return String(jobType || '').trim() === 'seeker'
    ? GUIN_STATUS.ORIGIN_SEEKER_IDLE
    : GUIN_STATUS.ORIGIN_GUIN_IDLE;
}

/** @deprecated 구인 전용 — guinMatchHelpers 호환 */
export const RECRUIT_DB_STATUS = GUIN_STATUS;
export const isRecruitMatchPendingStatus = isGuinMatchPendingStatus;
export const GUIN_STATUS_ALIAS = GUIN_STATUS;
