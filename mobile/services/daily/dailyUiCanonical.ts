/**
 * 일당 전용 UI·DB status 어휘 — 다른 메뉴·@ilkkun/api recruitUiCanonical import 금지.
 */
export const DAILY_PAGE = '일당' as const;
export const DAILY_PAGE_TITLE = {
  DAILY: '일당',
  /** @deprecated 유형별 제목 사용 — `resolveDailyDetailPageTitle` */
  DAILY_DETAIL: '일당상세',
  /** 기업회원 일당구인 등록 글 상세 */
  DAILY_POSTING_DETAIL: '일당구인상세',
  /** 개인회원 일당구직 등록 글 상세 */
  DAILY_SEEKER_DETAIL: '일당구직상세',
} as const;
export const DAILY_MATCH_TAB_TITLE = '일당' as const;
export const DAILY_MH_PAGE_TITLE = '일당매칭' as const;

/** 원글 type 기준 상세 상단 제목 — posting→일당구인상세, seeker→일당구직상세 */
export function resolveDailyDetailPageTitle(
  item: {
    type?: unknown;
    authorAccountType?: unknown;
    payType?: unknown;
  } | null | undefined,
): string {
  const t = String(item?.type ?? '').trim();
  if (t === 'seeker' || t === '구직') {
    return DAILY_PAGE_TITLE.DAILY_SEEKER_DETAIL;
  }
  if (t === 'posting' || t === '구인') {
    return DAILY_PAGE_TITLE.DAILY_POSTING_DETAIL;
  }
  /** 레거시 type 누락 — 개인·희망일당은 구직상세 */
  const acct = String(item?.authorAccountType ?? '')
    .trim()
    .toLowerCase();
  if (acct === 'personal' || acct === 'individual') {
    return DAILY_PAGE_TITLE.DAILY_SEEKER_DETAIL;
  }
  const pay = String(item?.payType ?? '').trim();
  if (pay === '희망일당' || pay.startsWith('희망')) {
    return DAILY_PAGE_TITLE.DAILY_SEEKER_DETAIL;
  }
  return DAILY_PAGE_TITLE.DAILY_POSTING_DETAIL;
}

export const DAILY_MATCH_DETAIL_PAGE_TITLE = {
  OWNER: '일당 매칭신청확인',
  APPLICANT: '일당 매칭신청확인',
} as const;

export function resolveDailyMatchDetailPageTitle(
  role: 'owner' | 'applicant' | null | undefined,
): string {
  if (role === 'owner') return DAILY_MATCH_DETAIL_PAGE_TITLE.OWNER;
  if (role === 'applicant') return DAILY_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
  return DAILY_MATCH_DETAIL_PAGE_TITLE.APPLICANT;
}

export const DAILY_STATUS = {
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

export const DAILY_MATCH_PROGRESS_STATUS = '일당매칭진행' as const;
export const DAILY_MATCH_PROGRESS_STATUS_SET = new Set<string>([
  DAILY_MATCH_PROGRESS_STATUS,
]);

export const DAILY_PENDING_APPLICATION_STATUSES = new Set<string>([
  DAILY_STATUS.LEGACY_PENDING,
  DAILY_STATUS.MH_GUIN_PROGRESS,
  DAILY_STATUS.MH_SEEKER_PROGRESS,
  DAILY_STATUS.MH_DAILY_PROGRESS,
  DAILY_STATUS.MH_ALBA_PROGRESS,
  DAILY_STATUS.ORIGIN_MATCHING,
  DAILY_STATUS.ORIGIN_SCHEDULE,
  DAILY_STATUS.ORIGIN_CONFIRMED,
]);

export const DAILY_LIVE_MATCH_ACTIVE_STATUSES = new Set<string>([
  DAILY_STATUS.ORIGIN_MATCHING,
  DAILY_STATUS.LEGACY_PENDING,
  DAILY_STATUS.MH_GUIN_PROGRESS,
  DAILY_STATUS.MH_SEEKER_PROGRESS,
  DAILY_STATUS.MH_DAILY_PROGRESS,
  DAILY_STATUS.MH_ALBA_PROGRESS,
  DAILY_STATUS.ORIGIN_SCHEDULE,
  DAILY_STATUS.ORIGIN_CONFIRMED,
]);

export const DAILY_CANCELLED_STATUSES = new Set<string>([
  DAILY_STATUS.CANCELLED,
  DAILY_STATUS.CANCELLED_SHORT,
]);

export function isDailyMatchPendingStatus(status: unknown): boolean {
  const s = String(status ?? '').trim();
  return s === DAILY_STATUS.LEGACY_PENDING || s === DAILY_MATCH_PROGRESS_STATUS;
}

export function dailyMatchProgressStatus(): string {
  return DAILY_MATCH_PROGRESS_STATUS;
}

export function recruitOriginIdleStatusForJobType(jobType: string | null | undefined): string {
  return String(jobType || '').trim() === 'seeker'
    ? DAILY_STATUS.ORIGIN_SEEKER_IDLE
    : DAILY_STATUS.ORIGIN_GUIN_IDLE;
}

/** @deprecated 일당 전용 — guinMatchHelpers 호환 */
export const RECRUIT_DB_STATUS = DAILY_STATUS;
export const isRecruitMatchPendingStatus = isDailyMatchPendingStatus;
export const DAILY_STATUS_ALIAS = DAILY_STATUS;
