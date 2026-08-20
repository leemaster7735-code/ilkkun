import { jobsRepo } from '../repositories';
import {
  fetchAlbaList,
  fetchAuctionList,
  fetchDailyWageList,
  fetchErrandList,
  fetchStoreTransferList,
} from '../repositories/adminMenuJobsApi';
import {
  fetchLiveMatchingAdmin,
  isLiveMatchingAdminApiEnabled,
  type LiveMatchingAdminRow,
} from './liveMatchingAdminApi';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  RECRUIT_DB_STATUS,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
} from '@ilkkun/api/contract/recruitUiCanonical';

export type MatchingTypeKey = '구인' | '구직' | '일당' | '아르바이트';

export type AdminTopBarCounts = {
  matchingByType: Record<MatchingTypeKey, number>;
  /** 금일 등록·매칭으로 잡힌 건수(당일 변화 감지용) */
  matchingTodayByType: Record<MatchingTypeKey, number>;
  matchingInProgressTotal: number;
  realEstate: { storeTransfer: number };
  productAuctionTotal: number;
  /** 부동산 금일 신규 등록(당일 변화) */
  storeTransferTodayReg: number;
  /** 상품경매 금일 신규 등록 */
  productAuctionTodayReg: number;
  /** 금일 성사(매칭완료 등) — 부동산 */
  storeTransferTodayDeal: number;
  /** 금일 성사 — 상품경매 */
  productAuctionTodayDeal: number;
  errandTotal: number;
  /** 심부름 금일 신규 등록 */
  errandTodayReg: number;
  /** 심부름 금일 완료(성사) */
  errandTodayCompleted: number;
  /** 커뮤니티 누적 등록(게시) */
  communityTotal: number;
  communityToday: number;
  /** 금일 기준(대시보드·API 연동 시 채움) */
  unmatchedToday: number;
  withdrawnToday: number;
};

type AnyJob = Record<string, unknown>;

const USE_MOCK =
  String((import.meta as unknown as { env?: { VITE_USE_MOCK?: string } }).env?.VITE_USE_MOCK ?? 'false') === 'true';

function normCat(j: AnyJob): string {
  return String(j.category ?? '').trim();
}

function classifyPostingSegment(
  job: AnyJob,
): '구인' | '일당' | '아르바이트' | typeof ERRAND_CATEGORY_CANONICAL | '기타' {
  if (isErrandCategoryRow(job)) return ERRAND_CATEGORY_CANONICAL;
  const cat = normCat(job);
  const et = String(job.employmentType ?? '');
  const payType = String(job.payType ?? '');
  if (et.includes('일당') || payType.includes('일당')) return '일당';
  if (et.includes('아르바이트') || et.includes('알바') || cat.includes('아르바이트')) return '아르바이트';
  return '구인';
}

function parseJobDate(job: AnyJob): Date | null {
  const raw = job.date ?? job.createdAt ?? job.registeredAt;
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const s = String(raw);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isTodayKST(d: Date): boolean {
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function isJobToday(job: AnyJob): boolean {
  const d = parseJobDate(job);
  return d != null && isTodayKST(d);
}

function classifyLiveMatchingAdminRow(row: LiveMatchingAdminRow): MatchingTypeKey {
  const cat = String(row.category || '').trim();
  if (cat === '구직') return '구직';
  const et = String(row.employmentType || '').trim();
  if (et.includes('일당') || cat === '일당') return '일당';
  if (et.includes('아르바이트') || et.includes('알바') || cat.includes('아르바이트')) return '아르바이트';
  return '구인';
}

/** 모바일·실시간매칭과 동일 — `isMatching` 만 보면 구인중(0건)만 있을 때 전부 0으로 보이는 문제 방지 */
function isJobMatchingInProgressForAdmin(job: AnyJob): boolean {
  if (job.isMatching === true) return true;
  const st = String(job.status ?? '').trim();
  if (job.isMatchHistory === true) {
    return RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st);
  }
  if (st === RECRUIT_DB_STATUS.ORIGIN_MATCHING) return true;
  if (RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st)) return true;
  return Math.max(0, Number(job.recruitCurrent ?? 0)) > 0;
}

/** 성사·완료로 간주되는 상태(매칭 종료 + 긍정 종료) */
function isDealClosed(job: AnyJob): boolean {
  if (job.isMatching === true) return false;
  const st = String(job.status ?? '');
  if (!st) return false;
  if (/대기|취소|거절|보류|반려/i.test(st)) return false;
  return /매칭완료|완료|성사|거래완료|종료|낙찰/i.test(st);
}

/** 성사·완료 시각(없으면 null — 오늘 성사로 치지 않음) */
function parseClosingDate(job: AnyJob): Date | null {
  const raw =
    job.completedAt ??
    job.matchedAt ??
    job.dealClosedAt ??
    job.closedAt ??
    job.matchCompletedAt ??
    job.updatedAt;
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? null : d;
}

function isDealClosedToday(job: AnyJob): boolean {
  if (!isDealClosed(job)) return false;
  const d = parseClosingDate(job);
  return d != null && isTodayKST(d);
}

async function fetchJobsSplit(): Promise<{ postings: AnyJob[]; seekers: AnyJob[] }> {
  if (USE_MOCK) {
    const jr = jobsRepo as { getJobsList: (c: string) => Promise<AnyJob[]> };
    const [postings, seekers] = await Promise.all([jr.getJobsList('구인'), jr.getJobsList('구직')]);
    return { postings, seekers };
  }
  const split = await (
    jobsRepo as { fetchAdminJobsSplit: (s?: AbortSignal) => Promise<{ postings: AnyJob[]; seekers: AnyJob[] }> }
  ).fetchAdminJobsSplit();
  return split;
}

export async function loadAdminTopBarCounts(): Promise<AdminTopBarCounts> {
  const { postings, seekers } = await fetchJobsSplit();

  let auctionPostings: AnyJob[] = [];
  let errandPostings: AnyJob[] = [];
  let dailyPostings: AnyJob[] = [];
  let albaPostings: AnyJob[] = [];
  let storeTransferPostings: AnyJob[] = [];
  if (!USE_MOCK) {
    const settled = await Promise.allSettled([
      fetchAuctionList(),
      fetchErrandList(),
      fetchDailyWageList(),
      fetchAlbaList(),
      fetchStoreTransferList()
    ]);
    [auctionPostings, errandPostings, dailyPostings, albaPostings, storeTransferPostings] = settled.map((r) => (r.status === 'fulfilled' ? (r.value as AnyJob[]) : []));
  }

  const matchingByType: Record<MatchingTypeKey, number> = {
    구인: 0,
    구직: 0,
    일당: 0,
    아르바이트: 0,
  };
  const matchingTodayByType: Record<MatchingTypeKey, number> = {
    구인: 0,
    구직: 0,
    일당: 0,
    아르바이트: 0,
  };

  for (const job of [...postings, ...dailyPostings, ...albaPostings]) {
    if (!isJobMatchingInProgressForAdmin(job)) continue;
    const seg = classifyPostingSegment(job);
    if (seg === '구인') matchingByType.구인 += 1;
    else if (seg === '일당') matchingByType.일당 += 1;
    else if (seg === '아르바이트') matchingByType.아르바이트 += 1;
    if (isJobToday(job)) {
      if (seg === '구인') matchingTodayByType.구인 += 1;
      else if (seg === '일당') matchingTodayByType.일당 += 1;
      else if (seg === '아르바이트') matchingTodayByType.아르바이트 += 1;
    }
  }
  for (const s of seekers) {
    if (!isJobMatchingInProgressForAdmin(s)) continue;
    matchingByType.구직 += 1;
    if (isJobToday(s)) matchingTodayByType.구직 += 1;
  }

  let matchingInProgressTotal =
    matchingByType.구인 + matchingByType.구직 + matchingByType.일당 + matchingByType.아르바이트;

  /** 실시간매칭 API SSOT — TopBar·모바일 라이브 목록과 동일 집계 */
  if (!USE_MOCK && isLiveMatchingAdminApiEnabled()) {
    try {
      const live = await fetchLiveMatchingAdmin();
      if (live.matchingByType) {
        matchingByType.구인 = live.matchingByType.구인 ?? 0;
        matchingByType.구직 = live.matchingByType.구직 ?? 0;
        matchingByType.일당 = live.matchingByType.일당 ?? 0;
        matchingByType.아르바이트 = live.matchingByType.아르바이트 ?? 0;
      } else {
        matchingByType.구인 = 0;
        matchingByType.구직 = 0;
        matchingByType.일당 = 0;
        matchingByType.아르바이트 = 0;
        for (const row of [...(live.personal || []), ...(live.corporate || [])]) {
          const seg = classifyLiveMatchingAdminRow(row);
          matchingByType[seg] += 1;
        }
      }
      matchingInProgressTotal =
        matchingByType.구인 + matchingByType.구직 + matchingByType.일당 + matchingByType.아르바이트;
    } catch (e) {
      console.warn('[adminJobCounts] live-matching SSOT fetch failed — fallback counts kept', e);
    }
  }

  let storeTransfer = 0;
  let productAuctionTotal = 0;
  let storeTransferTodayReg = 0;
  let productAuctionTodayReg = 0;
  let storeTransferTodayDeal = 0;
  let productAuctionTodayDeal = 0;
  for (const job of storeTransferPostings) {
    storeTransfer += 1;
    if (isJobToday(job)) storeTransferTodayReg += 1;
    if (isDealClosedToday(job)) storeTransferTodayDeal += 1;
  }
  for (const job of auctionPostings) {
    const cat = normCat(job);
    if (cat === '상품판매' || cat === '상품경매' || cat.includes('상품경매') || cat.includes('상품판매') || cat === '폐업제품') {
      productAuctionTotal += 1;
      if (isJobToday(job)) productAuctionTodayReg += 1;
      if (isDealClosedToday(job)) productAuctionTodayDeal += 1;
    }
  }

  let errandTotal = 0;
  let errandTodayReg = 0;
  let errandTodayCompleted = 0;
  for (const job of errandPostings) {
    if (isErrandCategoryRow(job)) {
      errandTotal += 1;
      if (isJobToday(job)) errandTodayReg += 1;
      if (isDealClosedToday(job)) errandTodayCompleted += 1;
    }
  }

  let communityTotal = 0;
  let communityToday = 0;
  for (const job of postings) {
    const cat = normCat(job);
    if (cat === '커뮤니티' || cat.includes('커뮤니티')) {
      communityTotal += 1;
      if (isJobToday(job)) communityToday += 1;
    }
  }

  return {
    matchingByType,
    matchingTodayByType,
    matchingInProgressTotal,
    realEstate: { storeTransfer },
    productAuctionTotal,
    storeTransferTodayReg,
    productAuctionTodayReg,
    storeTransferTodayDeal,
    productAuctionTodayDeal,
    errandTotal,
    errandTodayReg,
    errandTodayCompleted,
    communityTotal,
    communityToday,
    unmatchedToday: 0,
    withdrawnToday: 0,
  };
}
