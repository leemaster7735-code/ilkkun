/**
 * @see packages/ilkkun-api/src/contract/recruitUiCanonical.ts — SSOT
 * Node server·verify:contracts 동기화용 (.mjs). TS 변경 시 본 파일도 함께 수정.
 */

export const RECRUIT_MENU_KEYS = ['구인', '구직', '일당', '아르바이트'];

export const RECRUIT_PAGE_TITLE = {
  GUIN: '구인',
  GUIN_DETAIL: '구인상세',
  SEEKER: '구직',
  SEEKER_MATCH: '구직매칭',
  DAILY: '일당',
  ALBA: '아르바이트',
};

export const MATCH_HISTORY_PAGE_TITLE = '매칭내역';

export const RECRUIT_DB_STATUS = {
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
};

export const RECRUIT_MATCH_PROGRESS_STATUS = {
  구인: RECRUIT_DB_STATUS.MH_GUIN_PROGRESS,
  구직: RECRUIT_DB_STATUS.MH_SEEKER_PROGRESS,
  일당: RECRUIT_DB_STATUS.MH_DAILY_PROGRESS,
  아르바이트: RECRUIT_DB_STATUS.MH_ALBA_PROGRESS,
};

export const RECRUIT_MATCH_PROGRESS_STATUS_SET = new Set(
  Object.values(RECRUIT_MATCH_PROGRESS_STATUS),
);

export const RECRUIT_LIVE_MATCH_ACTIVE_STATUSES = new Set([
  RECRUIT_DB_STATUS.ORIGIN_MATCHING,
  RECRUIT_DB_STATUS.LEGACY_PENDING,
  ...RECRUIT_MATCH_PROGRESS_STATUS_SET,
  RECRUIT_DB_STATUS.ORIGIN_SCHEDULE,
  RECRUIT_DB_STATUS.ORIGIN_CONFIRMED,
]);

export function recruitOriginIdleStatusForJobType(jobType) {
  return String(jobType || '').trim() === 'seeker'
    ? RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE
    : RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE;
}

export function isRecruitMatchingInProgressJob(job) {
  if (!job) return false;
  if (job.isMatching === true) return true;
  const st = String(job.status || '').trim();
  if (job.isMatchHistory === true) {
    return RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st);
  }
  if (st === RECRUIT_DB_STATUS.ORIGIN_MATCHING) return true;
  if (RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st)) return true;
  return Math.max(0, Number(job.recruitCurrent ?? 0)) > 0;
}

export function countRecruitMatchingInProgressJobs(list) {
  if (!Array.isArray(list)) return 0;
  return list.filter((j) => isRecruitMatchingInProgressJob(j)).length;
}

/** 30분 매칭 창 — 만료 전만 진행 중으로 간주 */
export const RECRUIT_MATCH_WINDOW_MS = 30 * 60 * 1000;

function parseRecruitTimestampMs(raw) {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return n > 1e12 ? n : n * 1000;
  const parsed = new Date(String(raw)).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** @param {Record<string, unknown>|null|undefined} row @param {{ originRow?: Record<string, unknown>|null, allowOriginFallback?: boolean }} [opts] */
export function resolveRecruitMatchWindowEndMs(row, opts) {
  if (!row || typeof row !== 'object') return 0;
  const isMh =
    row.isMatchHistory === true ||
    String(row.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';

  const fromWindow = parseRecruitTimestampMs(row.matchWindowExpiresAt);
  if (fromWindow > 0) return fromWindow;

  const anchor = Math.max(
    parseRecruitTimestampMs(row.matchedAt),
    parseRecruitTimestampMs(row.errandMatchRequestedAt),
  );
  if (anchor > 0) return anchor + RECRUIT_MATCH_WINDOW_MS;

  if (isMh && opts?.allowOriginFallback !== true) return 0;

  const origin = opts?.originRow;
  if (!origin || typeof origin !== 'object') return 0;
  const originWindow = parseRecruitTimestampMs(origin.matchWindowExpiresAt);
  if (originWindow > 0) return originWindow;
  const originAnchor = Math.max(
    parseRecruitTimestampMs(origin.matchedAt),
    parseRecruitTimestampMs(origin.errandMatchRequestedAt),
  );
  return originAnchor > 0 ? originAnchor + RECRUIT_MATCH_WINDOW_MS : 0;
}

export function isRecruitLiveMatchWindowActive(job, nowMs = Date.now()) {
  if (!job || typeof job !== 'object') return true;
  const endMs = resolveRecruitMatchWindowEndMs(job);
  if (endMs <= 0) return true;
  return nowMs < endMs;
}

export function isRecruitMatchWindowExpired(row, nowMs = Date.now()) {
  if (!row || typeof row !== 'object') return false;
  const endMs = resolveRecruitMatchWindowEndMs(row);
  if (endMs <= 0) return false;
  return nowMs >= endMs;
}

const RECRUIT_LIVE_MATCH_PAGE_LABELS = new Set([
  RECRUIT_PAGE_TITLE.GUIN,
  RECRUIT_PAGE_TITLE.SEEKER,
  RECRUIT_PAGE_TITLE.DAILY,
  RECRUIT_PAGE_TITLE.ALBA,
]);

export function isRecruitLiveMatchChannelRow(job) {
  if (!job || typeof job !== 'object') return false;
  const page = String(job.matchSourcePage || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(page)) return true;
  const et = String(job.employmentType || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(et)) return true;
  const cat = String(job.category || '').trim();
  if (RECRUIT_LIVE_MATCH_PAGE_LABELS.has(cat)) return true;
  return false;
}

function recruitAuthorMemberNoUpper(job) {
  const profile = job.profile && typeof job.profile === 'object' ? job.profile : {};
  const author = job.author && typeof job.author === 'object' ? job.author : {};
  const candidates = [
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

export function isRecruitEmployerAuthorListing(job, pageTitle) {
  if (!job || typeof job !== 'object') return false;
  const typ = String(job.type || '').trim();
  if (typ === 'seeker') return false;
  const page = String(pageTitle || job.matchSourcePage || job.page || '').trim();
  if (page === RECRUIT_PAGE_TITLE.GUIN) return true;
  const mid = recruitAuthorMemberNoUpper(job);
  if (mid.startsWith('IL-')) return false;
  if (mid.startsWith('UN-')) return true;
  const aat = String(job.authorAccountType || '').trim().toUpperCase();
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

export function isRecruitAdminLiveMatchingOriginVisible(job, nowMs = Date.now()) {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  if (job.isDeleted === true || job.archivedToAdminRealtime === true) return false;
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

export function isRecruitOriginDoneForLiveList(job) {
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
    isPosting && (!Number.isFinite(totalRaw) || totalRaw < 1) ? 1 : Math.max(0, totalRaw);
  if (total <= 0) return false;
  const completed = Math.max(0, Number(job.recruitCompletedCount ?? 0));
  return completed >= total;
}

export function isRecruitAdPeriodEnded(job, nowMs = Date.now()) {
  if (!job || typeof job !== 'object') return false;
  const raw = String(job.adEndDate || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return false;
  const endMs = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
  if (!Number.isFinite(endMs)) return false;
  return nowMs > endMs;
}

const RECRUIT_LIST_PHASE_HIDDEN = new Set(['admin_realtime_complete', 'purged_no_match']);

function isRecruitListPhaseHidden(job) {
  const phases = [job.guinListPhase, job.gujikListPhase, job.dailyListPhase, job.albaListPhase];
  for (const raw of phases) {
    const phase = String(raw || '').trim();
    if (RECRUIT_LIST_PHASE_HIDDEN.has(phase)) return true;
  }
  return false;
}

function isRecruitGuinPostingOriginRow(job) {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.GUIN) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === '';
}

function isRecruitGujikSeekerOriginRow(job) {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.SEEKER && page !== 'search') return false;
  return String(job.type || '').trim() === 'seeker';
}

function isRecruitDailyOriginRow(job) {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.DAILY) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

function isRecruitAlbaOriginRow(job) {
  if (!job || typeof job !== 'object' || job.isMatchHistory === true) return false;
  const page = String(job.matchSourcePage || job.page || '').trim();
  if (page && page !== RECRUIT_PAGE_TITLE.ALBA) return false;
  const t = String(job.type || '').trim();
  return t === 'posting' || t === 'seeker' || t === '';
}

export function isRecruitAdminLiveMatchingListVisible(job, nowMs = Date.now()) {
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

export function adminRecruitLiveDisplayStatus(job, nowMs = Date.now()) {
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
  const inProgress =
    windowActive &&
    (cur > 0 ||
      RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st) ||
      job.isMatching === true);
  if (inProgress) return RECRUIT_DB_STATUS.ORIGIN_MATCHING;
  if (t === 'posting' || menu === RECRUIT_PAGE_TITLE.GUIN) {
    return RECRUIT_DB_STATUS.ORIGIN_GUIN_IDLE;
  }
  if (t === 'seeker' || menu === RECRUIT_PAGE_TITLE.SEEKER) {
    return RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE;
  }
  return st || RECRUIT_DB_STATUS.ORIGIN_SEEKER_IDLE;
}
