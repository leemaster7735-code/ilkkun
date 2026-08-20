/**
 * 구인·구직·일당·아르바이트 — 화면 제목·버튼·DB `status`·`matchSourcePage` 단일 진실.
 * 모바일·PC 관리자·Node 서버는 본 파일(또는 `mobile/services/recruit/recruitUiCanonical.mjs`)만 참조합니다.
 * 변경 시 루트 `npm run verify:contracts` 의 recruit-ui 검증이 통과해야 합니다.
 */

export const RECRUIT_MENU_KEYS = ['구인', '구직', '일당', '아르바이트'] as const;
export type RecruitMenuKey = (typeof RECRUIT_MENU_KEYS)[number];

/** 사이드 메뉴·SubPage `title` */
export const RECRUIT_PAGE_TITLE = {
  GUIN: '구인',
  GUIN_DETAIL: '구인상세',
  SEEKER: '구직',
  SEEKER_DETAIL: '구직상세',
  SEEKER_MATCH: '구직매칭',
  DAILY: '일당',
  /** @deprecated 유형별 — DAILY_POSTING_DETAIL / DAILY_SEEKER_DETAIL */
  DAILY_DETAIL: '일당상세',
  DAILY_POSTING_DETAIL: '일당구인상세',
  DAILY_SEEKER_DETAIL: '일당구직상세',
  ALBA: '아르바이트',
  /** @deprecated */
  ALBA_DETAIL: '아르바이트상세',
  ALBA_POSTING_DETAIL: '알바구인상세',
  ALBA_SEEKER_DETAIL: '알바구직상세',
} as const;

export const MATCH_HISTORY_PAGE_TITLE = '매칭내역' as const;
export const MATCH_HISTORY_LEGACY_PAGE_TITLE = '진행내역' as const;

/**
 * DB `jobs.status` · API 응답 — UI 표기와 동일 문자열을 저장합니다.
 * (원글 idle: posting→구인중, seeker→대기중 / MH: ○○매칭진행)
 */
export const RECRUIT_DB_STATUS = {
  ORIGIN_GUIN_IDLE: '구인중',
  ORIGIN_SEEKER_IDLE: '대기중',
  ORIGIN_MATCHING: '매칭중',
  ORIGIN_MATCH_COMPLETE: '매칭완료',
  ORIGIN_SCHEDULE: '일정협의중',
  ORIGIN_CONFIRMED: '매칭확정',
  /** 구인 MH — 신청자 최종 확정(도장·DB) */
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

/** DB `matchSourcePage` / `page` — 메뉴 식별(업종 `category` 와 다름) */
export const RECRUIT_MATCH_SOURCE_PAGE: Record<RecruitMenuKey, RecruitMenuKey> = {
  구인: '구인',
  구직: '구직',
  일당: '일당',
  아르바이트: '아르바이트',
};

/** 카드·실시간매칭 중앙 pill — 원글 대기(신청 없음) */
export const RECRUIT_ORIGIN_IDLE_LABEL: Record<'posting' | 'seeker', string> = {
  posting: RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE,
  seeker: RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE,
};

/** 카드·실시간매칭 — 신청 1건 이상 */
export const RECRUIT_ORIGIN_ACTIVE_LABEL = RECRUIT_DB_STATUS.ORIGIN_MATCHING;

/** 상세·카드 매칭 버튼 */
export const RECRUIT_APPLY_BUTTON_LABEL: Record<
  RecruitMenuKey,
  { idle: string; inProgress: string }
> = {
  구인: { idle: '구인매칭', inProgress: '구인매칭 진행중' },
  구직: { idle: '구직매칭', inProgress: '구직매칭 진행중' },
  일당: { idle: '일당매칭', inProgress: '일당매칭 진행중' },
  아르바이트: { idle: '아르바이트매칭', inProgress: '아르바이트매칭 진행중' },
};

export const RECRUIT_MATCH_PROGRESS_STATUS: Record<RecruitMenuKey, string> = {
  구인: RECRUIT_DB_STATUS.MH_GUIN_PROGRESS,
  구직: RECRUIT_DB_STATUS.MH_SEEKER_PROGRESS,
  일당: RECRUIT_DB_STATUS.MH_DAILY_PROGRESS,
  아르바이트: RECRUIT_DB_STATUS.MH_ALBA_PROGRESS,
};

export const RECRUIT_MATCH_PROGRESS_STATUS_SET = new Set<string>(
  Object.values(RECRUIT_MATCH_PROGRESS_STATUS),
);

/** 매칭내역·신청 차단 — 진행 중으로 보는 status */
export const RECRUIT_PENDING_APPLICATION_STATUSES = new Set<string>([
  RECRUIT_DB_STATUS.LEGACY_PENDING,
  RECRUIT_DB_STATUS.MH_GUIN_PROGRESS,
  RECRUIT_DB_STATUS.MH_SEEKER_PROGRESS,
  RECRUIT_DB_STATUS.MH_DAILY_PROGRESS,
  RECRUIT_DB_STATUS.MH_ALBA_PROGRESS,
  RECRUIT_DB_STATUS.ORIGIN_MATCHING,
  RECRUIT_DB_STATUS.ORIGIN_SCHEDULE,
  RECRUIT_DB_STATUS.ORIGIN_CONFIRMED,
]);

export const RECRUIT_CANCELLED_STATUSES = new Set<string>([
  RECRUIT_DB_STATUS.CANCELLED,
  RECRUIT_DB_STATUS.CANCELLED_SHORT,
]);

/** 서버·관리자 실시간매칭 — 노출 대상 MH·원글 진행 status */
export const RECRUIT_LIVE_MATCH_ACTIVE_STATUSES = new Set<string>([
  RECRUIT_DB_STATUS.ORIGIN_MATCHING,
  RECRUIT_DB_STATUS.LEGACY_PENDING,
  ...RECRUIT_MATCH_PROGRESS_STATUS_SET,
  RECRUIT_DB_STATUS.ORIGIN_SCHEDULE,
  RECRUIT_DB_STATUS.ORIGIN_CONFIRMED,
]);

export function isMatchHistoryPageTitle(pageTitle: string | null | undefined): boolean {
  const s = String(pageTitle ?? '').trim();
  return s === MATCH_HISTORY_PAGE_TITLE || s === MATCH_HISTORY_LEGACY_PAGE_TITLE;
}

export function normalizeRecruitPageTitleToMenuKey(pageTitle: string): RecruitMenuKey | '' {
  const t = String(pageTitle || '').trim();
  if (t === RECRUIT_PAGE_TITLE.SEEKER_MATCH) return '구직';
  if (t.endsWith('상세')) return t.replace(/상세$/, '') as RecruitMenuKey;
  if ((RECRUIT_MENU_KEYS as readonly string[]).includes(t)) return t as RecruitMenuKey;
  return '';
}

export function resolveRecruitMatchMenuKey(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): RecruitMenuKey {
  const fromPage = normalizeRecruitPageTitleToMenuKey(String(pageTitle || ''));
  if (fromPage) return fromPage;
  const fromSource = String((row as Record<string, unknown>)?.matchSourcePage || '').trim();
  if ((RECRUIT_MENU_KEYS as readonly string[]).includes(fromSource)) {
    return fromSource as RecruitMenuKey;
  }
  const empType = String((row as Record<string, unknown>)?.employmentType || '').trim();
  if (empType === '일당') return '일당';
  if (empType === '아르바이트') return '아르바이트';
  const rt = String((row as Record<string, unknown>)?.type || '').trim();
  if (rt === 'seeker') return '구직';
  return '구인';
}

export function recruitOriginIdleStatusForJobType(
  jobType: string | null | undefined,
): string {
  return String(jobType || '').trim() === 'seeker'
    ? RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE
    : RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE;
}

export function recruitMatchProgressStatus(menu: RecruitMenuKey): string {
  return RECRUIT_MATCH_PROGRESS_STATUS[menu];
}

export function isRecruitMatchPendingStatus(status: unknown): boolean {
  const s = String(status ?? '').trim();
  return (
    s === RECRUIT_DB_STATUS.LEGACY_PENDING || RECRUIT_MATCH_PROGRESS_STATUS_SET.has(s)
  );
}

export function getRecruitApplyButtonLabels(pageTitle: string): {
  idle: string;
  inProgress: string;
} {
  const menu = normalizeRecruitPageTitleToMenuKey(pageTitle);
  if (menu) return RECRUIT_APPLY_BUTTON_LABEL[menu];
  return { idle: '매칭', inProgress: '매칭 진행중' };
}

/** 30분 매칭 창 — 만료 전만 진행 중으로 간주 */
export const RECRUIT_MATCH_WINDOW_MS = 30 * 60 * 1000;

function parseRecruitTimestampMs(raw: unknown): number {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return n > 1e12 ? n : n * 1000;
  const parsed = new Date(String(raw)).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * 매칭 신청 시각 기준 30분 창 종료 시각(ms).
 * 우선순위: matchWindowExpiresAt → matchedAt/errandMatchRequestedAt + 30분
 * (MH 행은 origin 만료 혼용 금지 — 카운트 불일치 방지)
 */
export function resolveRecruitMatchWindowEndMs(
  row: Record<string, unknown> | null | undefined,
  opts?: { originRow?: Record<string, unknown> | null; allowOriginFallback?: boolean },
): number {
  if (!row || typeof row !== 'object') return 0;
  const isMh =
    row.isMatchHistory === true ||
    String(row.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';

  const fromWindow = parseRecruitTimestampMs(
    (row as { matchWindowExpiresAt?: unknown }).matchWindowExpiresAt,
  );
  if (fromWindow > 0) return fromWindow;

  const anchor = Math.max(
    parseRecruitTimestampMs((row as { matchedAt?: unknown }).matchedAt),
    parseRecruitTimestampMs((row as { errandMatchRequestedAt?: unknown }).errandMatchRequestedAt),
  );
  if (anchor > 0) return anchor + RECRUIT_MATCH_WINDOW_MS;

  if (isMh && opts?.allowOriginFallback !== true) return 0;

  const origin = opts?.originRow;
  if (!origin || typeof origin !== 'object') return 0;
  const originWindow = parseRecruitTimestampMs(
    (origin as { matchWindowExpiresAt?: unknown }).matchWindowExpiresAt,
  );
  if (originWindow > 0) return originWindow;
  const originAnchor = Math.max(
    parseRecruitTimestampMs((origin as { matchedAt?: unknown }).matchedAt),
    parseRecruitTimestampMs((origin as { errandMatchRequestedAt?: unknown }).errandMatchRequestedAt),
  );
  return originAnchor > 0 ? originAnchor + RECRUIT_MATCH_WINDOW_MS : 0;
}

export function isRecruitLiveMatchWindowActive(
  job: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!job || typeof job !== 'object') return true;
  const endMs = resolveRecruitMatchWindowEndMs(job);
  if (endMs <= 0) return true;
  return nowMs < endMs;
}

/** 30분 매칭 창 만료 — 구인매칭 탭 「매칭종료」 표시용 */
export function isRecruitMatchWindowExpired(
  row: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!row || typeof row !== 'object') return false;
  const endMs = resolveRecruitMatchWindowEndMs(row);
  if (endMs <= 0) return false;
  return nowMs >= endMs;
}

const RECRUIT_LIVE_MATCH_PAGE_LABELS = new Set<string>([
  RECRUIT_PAGE_TITLE.GUIN,
  RECRUIT_PAGE_TITLE.SEEKER,
  RECRUIT_PAGE_TITLE.DAILY,
  RECRUIT_PAGE_TITLE.ALBA,
]);

/** 구인·구직·일당·아르바이트 실시간매칭 채널 여부 (원글·MH 공통) */
export function isRecruitLiveMatchChannelRow(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object') return false;
  const page = String(job.matchSourcePage || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(page)) return true;
  const et = String(job.employmentType || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(et)) return true;
  const cat = String(job.category || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(cat)) return true;
  return false;
}

function recruitAuthorMemberNoUpper(job: Record<string, unknown>): string {
  const profile = (job.profile && typeof job.profile === 'object' ? job.profile : {}) as Record<
    string,
    unknown
  >;
  const author = (job.author && typeof job.author === 'object' ? job.author : {}) as Record<
    string,
    unknown
  >;
  const candidates: unknown[] = [
    job.memberNo,
    job.authorMemberNo,
    job.sellerMemberNo,
    job.employerMemberNo,
    job.enterpriseMemberNo,
    job.personalMemberNo,
    job.memberNumber,
    job.authorMemberNumber,
    job.userMemberNo,
    profile.memberNo,
    profile.memberNumber,
    author.memberNo,
    author.memberNumber,
  ];
  for (const v of candidates) {
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s.toUpperCase();
  }
  return '';
}

/**
 * 구인·일당·아르바이트 등록글 — 기업(구인) 등록자 여부 SSOT.
 * 모바일 카드 라벨(기업/개인)·PC 관리자 실시간매칭 기업/개인 탭 분류를 동일하게 맞춥니다.
 */
export function isRecruitEmployerAuthorListing(
  job: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): boolean {
  if (!job || typeof job !== 'object') return false;
  const typ = String(job.type || '').trim();
  if (typ === 'seeker') return false;
  const page = String(pageTitle || job.matchSourcePage || job.page || '').trim();
  if (page === RECRUIT_PAGE_TITLE.GUIN) return true;

  const mid = recruitAuthorMemberNoUpper(job);
  if (mid.startsWith('IL-')) return false;
  if (mid.startsWith('UN-')) return true;

  const aat = String(job.authorAccountType || '')
    .trim()
    .toUpperCase();
  if (aat === 'PERSONAL' || aat === 'WORKER' || aat === 'INDIVIDUAL') return false;
  if (
    aat === 'CORPORATE' ||
    aat === 'COMPANY' ||
    aat === 'ENTERPRISE' ||
    aat.includes('EMPLOY')
  ) {
    return true;
  }
  if (typ === 'posting' && page !== RECRUIT_PAGE_TITLE.SEEKER) return true;
  return !!(job.storeName || job.tradeName || job.businessName);
}

function isRecruitJobSoftDeletedOrHidden(job: Record<string, unknown>): boolean {
  if (job.isDeleted === true || String(job.isDeleted || '').toLowerCase() === 'true') return true;
  if (job.hideFromMatchList === true || String(job.hideFromMatchList || '').toLowerCase() === 'true') {
    return true;
  }
  return false;
}

/**
 * PC 관리자 실시간매칭 — 원글(posting/seeker) 노출 규칙.
 * 모바일 4대 메뉴 라이브 목록과 동일 SSOT.
 */
export function isRecruitAdminLiveMatchingOriginVisible(
  job: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  if (isRecruitJobSoftDeletedOrHidden(job) || job.archivedToAdminRealtime === true) return false;
  if (!isRecruitLiveMatchChannelRow(job)) return false;
  const st = String(job.status || '').trim();
  if (job.isMatching === true) return true;
  if (Math.max(0, Number(job.recruitCurrent ?? 0)) > 0) return true;
  if (RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) || st === '매칭중') return true;
  if (
    st === RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE ||
    st === RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE ||
    st === '구인중' ||
    st === '대기중' ||
    st === '구직중' ||
    st === ''
  ) {
    return true;
  }
  const createdMs = new Date(String(job.createdAt || job.date || 0)).getTime();
  if (Number.isFinite(createdMs) && createdMs > 0 && nowMs - createdMs < 30 * 60 * 1000) {
    return true;
  }
  return false;
}

/** 모집 정원·매칭완료 — 라이브 목록(모바일·PC 실시간매칭)에서 제외 */
export function isRecruitOriginDoneForLiveList(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const st = String(job.status || '').trim();
  if (
    st === '매칭완료' ||
    st === RECRUIT_DB_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === RECRUIT_DB_STATUS.GUIN_CONFIRMED
  ) {
    return true;
  }
  const totalRaw = Number(job.recruitTotal ?? 0);
  const t = String(job.type || '').trim();
  const isPosting = t === 'posting' || t === '';
  const total =
    isPosting && (!Number.isFinite(totalRaw) || totalRaw < 1)
      ? 1
      : Math.max(0, totalRaw);
  if (total <= 0) return false;
  const completed = Math.max(0, Number(job.recruitCompletedCount ?? 0));
  /** 구인 posting — 매칭완료 N명이 모집 정원 N에 도달할 때만 라이브 목록 제외 (진행 중 신청 무관) */
  return completed >= total;
}

/**
 * 광고(모집) 기간 종료 여부 — `adEndDate`(YYYY-MM-DD) 당일 23:59:59 초과.
 * 구인 `guinListingArchiveHint` 와 동일 판정을 4대 메뉴 라이브 목록에 공통 적용합니다.
 */
export function isRecruitAdPeriodEnded(
  job: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!job || typeof job !== 'object') return false;
  const raw = String((job as { adEndDate?: unknown }).adEndDate || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return false;
  const endMs = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    23,
    59,
    59,
    999,
  ).getTime();
  if (!Number.isFinite(endMs)) return false;
  return nowMs > endMs;
}

const RECRUIT_LIST_PHASE_HIDDEN = new Set(['admin_realtime_complete', 'purged_no_match']);

function isRecruitListPhaseHidden(job: Record<string, unknown>): boolean {
  const phases = [
    job.guinListPhase,
    job.gujikListPhase,
    job.dailyListPhase,
    job.albaListPhase,
  ];
  for (const raw of phases) {
    const phase = String(raw || '').trim();
    if (RECRUIT_LIST_PHASE_HIDDEN.has(phase)) return true;
  }
  return false;
}

function isRecruitGuinPostingOriginRow(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.GUIN) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === '';
}

function isRecruitGujikSeekerOriginRow(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.SEEKER && page !== 'search') return false;
  return String(job.type || '').trim() === 'seeker';
}

function isRecruitDailyOriginRow(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.DAILY) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

function isRecruitAlbaOriginRow(
  job: Record<string, unknown> | null | undefined,
): boolean {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.ALBA) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

/**
 * PC 관리자 실시간매칭·모바일 4메뉴 라이브 목록 — 동일 노출 규칙.
 * hideFrom*List · *ListPhase(admin_realtime_complete) · 메뉴별 원글 타입까지 포함.
 */
export function isRecruitAdminLiveMatchingListVisible(
  job: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!isRecruitAdminLiveMatchingOriginVisible(job, nowMs)) return false;
  if (isRecruitOriginDoneForLiveList(job)) return false;
  if (isRecruitAdPeriodEnded(job, nowMs)) return false;
  if (isRecruitListPhaseHidden(job)) return false;
  if (isRecruitGuinPostingOriginRow(job)) {
    if (job.hideFromGuinList === true) return false;
    return true;
  }
  if (isRecruitGujikSeekerOriginRow(job)) {
    if (job.hideFromGujikList === true) return false;
    return true;
  }
  if (isRecruitDailyOriginRow(job)) {
    if (job.hideFromDailyList === true) return false;
    return true;
  }
  if (isRecruitAlbaOriginRow(job)) {
    if (job.hideFromAlbaList === true) return false;
    return true;
  }
  return false;
}

/** PC 실시간매칭 행 — API `status` 필드(표시·DB 정렬) */
export function adminRecruitLiveDisplayStatus(
  job: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!job) return RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE;
  const isMh = job.isMatchHistory === true;
  const st = String(job.status || '').trim();
  const cur = Math.max(0, Number(job.recruitCurrent ?? 0));
  const t = String(job.type || '').trim();
  const menu = String(job.matchSourcePage || job.page || job.category || '').trim();
  if (isMh) {
    if (!isRecruitLiveMatchWindowActive(job, nowMs)) {
      return recruitOriginIdleStatusForJobType(t);
    }
    return st || '—';
  }
  const windowActive = isRecruitLiveMatchWindowActive(job, nowMs);
  const matchingFields =
    cur > 0 ||
    RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) ||
    job.isMatching === true;
  const inProgress = matchingFields && (windowActive || matchingFields);
  if (inProgress) return RECRUIT_DB_STATUS.ORIGIN_MATCHING;
  if (t === 'posting' || menu === RECRUIT_PAGE_TITLE.GUIN) {
    return RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE;
  }
  if (t === 'seeker' || menu === RECRUIT_PAGE_TITLE.SEEKER) {
    return RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE;
  }
  return st || RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE;
}

/** PC 실시간매칭 카드 중앙 pill (기업 탭=구인, 개인 탭=구직) */
export function liveMatchRowCenterStatus(
  row: {
    status?: string;
    employmentType?: string;
    category?: string;
    target?: unknown;
    matchWindowExpiresAt?: string | null;
    type?: string;
  },
  variant: 'worker' | 'employer',
  nowMs: number = Date.now(),
): { label: string; inMatch: boolean } {
  const st = String(row.status || '').trim();
  const et = String(row.employmentType || row.category || '').trim();
  const hasTarget = Boolean(row.target);
  const windowActive = isRecruitLiveMatchWindowActive(row, nowMs);
  const inMatch =
    windowActive &&
    (hasTarget ||
      st === RECRUIT_DB_STATUS.ORIGIN_MATCHING ||
      RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st));
  if (inMatch) return { label: RECRUIT_ORIGIN_ACTIVE_LABEL, inMatch: true };
  if (variant === 'employer' || et === RECRUIT_PAGE_TITLE.GUIN) {
    return { label: RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE, inMatch: false };
  }
  return { label: RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE, inMatch: false };
}
