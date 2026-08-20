/**
 * 아르바이트 전용 UI·DB status 어휘 — 다른 메뉴·@ilkkun/api recruitUiCanonical import 금지.
 */
export const ALBA_PAGE = '아르바이트' as const;
export const ALBA_PAGE_TITLE = {
  ALBA: '아르바이트',
  /** @deprecated 유형별 제목 — resolveAlbaDetailPageTitle */
  ALBA_DETAIL: '아르바이트상세',
  /** 기업 알바구인 상세 */
  ALBA_POSTING_DETAIL: '알바구인상세',
  /** 개인 알바구직 상세 */
  ALBA_SEEKER_DETAIL: '알바구직상세',
} as const;

/** posting→알바구인상세, seeker→알바구직상세 */
export function resolveAlbaDetailPageTitle(
  item: {
    type?: unknown;
    authorAccountType?: unknown;
    payType?: unknown;
  } | null | undefined,
): string {
  const t = String(item?.type ?? '').trim();
  if (t === 'seeker' || t === '구직') {
    return ALBA_PAGE_TITLE.ALBA_SEEKER_DETAIL;
  }
  if (t === 'posting' || t === '구인') {
    return ALBA_PAGE_TITLE.ALBA_POSTING_DETAIL;
  }
  const acct = String(item?.authorAccountType ?? '')
    .trim()
    .toLowerCase();
  if (acct === 'personal' || acct === 'individual') {
    return ALBA_PAGE_TITLE.ALBA_SEEKER_DETAIL;
  }
  const pay = String(item?.payType ?? '').trim();
  if (pay === '희망시급' || pay.startsWith('희망')) {
    return ALBA_PAGE_TITLE.ALBA_SEEKER_DETAIL;
  }
  return ALBA_PAGE_TITLE.ALBA_POSTING_DETAIL;
}

export const ALBA_MATCH_TAB_TITLE = '아르바이트' as const;
export const ALBA_MH_PAGE_TITLE = '아르바이트매칭' as const;

export const ALBA_MATCH_DETAIL_PAGE_TITLE = {
  OWNER: '아르바이트 매칭신청확인',
  APPLICANT: '아르바이트 매칭신청확인',
} as const;

export function resolveAlbaMatchDetailPageTitle(
  role: 'owner' | 'applicant' | null | undefined,
): string {
  if (role === 'owner') return ALBA_MATCH_DETAIL_PAGE_TITLE.OWNER;
  if (role === 'applicant') return ALBA_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
  return ALBA_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
}

export const ALBA_STATUS = {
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

export const ALBA_MATCH_PROGRESS_STATUS = '아르바이트매칭진행' as const;
export const ALBA_MATCH_PROGRESS_STATUS_SET = new Set<string>([
  ALBA_MATCH_PROGRESS_STATUS,
]);

export const ALBA_PENDING_APPLICATION_STATUSES = new Set<string>([
  ALBA_STATUS.LEGACY_PENDING,
  ALBA_STATUS.MH_GUIN_PROGRESS,
  ALBA_STATUS.MH_SEEKER_PROGRESS,
  ALBA_STATUS.MH_DAILY_PROGRESS,
  ALBA_STATUS.MH_ALBA_PROGRESS,
  ALBA_STATUS.ORIGIN_MATCHING,
  ALBA_STATUS.ORIGIN_SCHEDULE,
  ALBA_STATUS.ORIGIN_CONFIRMED,
]);

export const ALBA_LIVE_MATCH_ACTIVE_STATUSES = new Set<string>([
  ALBA_STATUS.ORIGIN_MATCHING,
  ALBA_STATUS.LEGACY_PENDING,
  ALBA_STATUS.MH_GUIN_PROGRESS,
  ALBA_STATUS.MH_SEEKER_PROGRESS,
  ALBA_STATUS.MH_DAILY_PROGRESS,
  ALBA_STATUS.MH_ALBA_PROGRESS,
  ALBA_STATUS.ORIGIN_SCHEDULE,
  ALBA_STATUS.ORIGIN_CONFIRMED,
]);

export const ALBA_CANCELLED_STATUSES = new Set<string>([
  ALBA_STATUS.CANCELLED,
  ALBA_STATUS.CANCELLED_SHORT,
]);

export function isAlbaMatchPendingStatus(status: unknown): boolean {
  const s = String(status ?? '').trim();
  return s === ALBA_STATUS.LEGACY_PENDING || s === ALBA_MATCH_PROGRESS_STATUS;
}

export function albaMatchProgressStatus(): string {
  return ALBA_MATCH_PROGRESS_STATUS;
}

export function recruitOriginIdleStatusForJobType(jobType: string | null | undefined): string {
  return String(jobType || '').trim() === 'seeker'
    ? ALBA_STATUS.ORIGIN_SEEKER_IDLE
    : ALBA_STATUS.ORIGIN_GUIN_IDLE;
}

/** @deprecated 아르바이트 전용 — guinMatchHelpers 호환 */
export const RECRUIT_DB_STATUS = ALBA_STATUS;
export const isRecruitMatchPendingStatus = isAlbaMatchPendingStatus;
export const ALBA_STATUS_ALIAS = ALBA_STATUS;
