/**
 * 매칭·상태 변경 시 — **해당 메뉴만** 캐시 무효화 + 목록 갱신 신호.
 * 공용 jobsListRefresh BC 는 사용하지 않음.
 * notify 는 메뉴별 350ms coalesce — SSE 폭주 시 HTTP GET 중복 방지.
 */
import { invalidateAuctionListLiveCache } from '../repositories/auctionRepo';
import { invalidateErrandListLiveCache } from '../repositories/errandRepo';
import { invalidateGuinJobsListLiveCache } from '../repositories/guinRepo';
import { invalidateGujikJobsListLiveCache } from '../repositories/gujikRepo';
import { invalidateDailyJobsListLiveCache } from '../repositories/dailyWageRepo';
import { invalidateAlbaJobsListLiveCache } from '../repositories/albaRepo';
import { invalidateJobsListLiveCache } from '../repositories/jobsListCache';
import { invalidateJobsMatchHistoryLiveCache } from '../repositories/jobsRepo';
import { ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '../repositories/errandRepo';
import { notifyGuinListRefresh } from '../guin/guinListRefresh';
import { notifyGujikListRefresh } from '../gujik/gujikListRefresh';
import { notifyDailyListRefresh } from '../daily/dailyListRefresh';
import { notifyAlbaListRefresh } from '../alba/albaListRefresh';
import { notifyErrandListRefresh } from '../errand/errandListRefresh';
import { MATCH_HISTORY_PAGE_TITLE } from '../../components/mobile/constants/matchHistoryPageTitle';
import { isBatterySaverEnabled } from '../utils/batterySaverStore';
import { tracePerf } from '../debug/perfTrace';

export type ForceJobsRefreshOpts = {
  pages?: string[];
  bustMatchHistory?: boolean;
  bustRecruitLists?: boolean;
  reason?: string;
};

/** menuKey → 클라이언트 pageTitle */
const MENU_KEY_TO_PAGE: Record<string, string> = {
  recruit: '구인',
  search: '구직',
  daily: '일당',
  alba: '아르바이트',
  storeTransfer: '부동산',
  lease: '부동산',
  errand: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  closeout: '상품판매',
  match: MATCH_HISTORY_PAGE_TITLE,
};

/** menuKey / pageTitle → MH 캐시 스코프 */
const PAGE_TO_MH_SCOPE: Record<string, string> = {
  구인: 'guin',
  구직: 'gujik',
  일당: 'daily',
  아르바이트: 'alba',
  [ERRAND_SUBPAGE_OR_LIST_CONTEXT]: 'errand',
  심부름: 'errand',
  상품판매: 'auction',
  상품경매: 'auction',
  폐업제품: 'auction',
  부동산: 'storeTransfer',
  점포임대: 'storeTransfer',
  상점임대: 'storeTransfer',
  상가임대: 'storeTransfer',
};

const MENU_KEY_TO_MH_SCOPE: Record<string, string> = {
  recruit: 'guin',
  search: 'gujik',
  daily: 'daily',
  alba: 'alba',
  errand: 'errand',
  closeout: 'auction',
  storeTransfer: 'storeTransfer',
  lease: 'storeTransfer',
};

const NOTIFY_COALESCE_MS = 350;

type PendingNotify = {
  bustLiveCache: boolean;
  bustMatchHistory: boolean;
  timer: ReturnType<typeof setTimeout> | null;
};

const pendingNotifyByPage = new Map<string, PendingNotify>();

function notifyMenuPageImmediate(
  page: string,
  opts: { immediate?: boolean; bustLiveCache?: boolean; bustMatchHistory?: boolean },
): void {
  const p = String(page || '').trim();
  if (p === '구인') notifyGuinListRefresh(p, opts);
  else if (p === '구직') notifyGujikListRefresh(p, opts);
  else if (p === '일당') notifyDailyListRefresh(p, opts);
  else if (p === '아르바이트') notifyAlbaListRefresh(p, opts);
  else if (p === ERRAND_SUBPAGE_OR_LIST_CONTEXT || p.includes('심부름'))
    notifyErrandListRefresh(p, opts);
}

/** 동일 메뉴 notify 를 coalesce — 캐시 무효화는 즉시, UI refetch 신호만 지연 병합 */
function scheduleNotifyMenuPage(
  page: string,
  opts: { bustLiveCache?: boolean; bustMatchHistory?: boolean },
): void {
  const p = String(page || '').trim();
  if (!p) return;
  const prev = pendingNotifyByPage.get(p);
  const bustLiveCache = prev?.bustLiveCache === true || opts.bustLiveCache === true;
  const bustMatchHistory = prev?.bustMatchHistory === true || opts.bustMatchHistory === true;
  if (prev?.timer != null) clearTimeout(prev.timer);
  const timer = setTimeout(() => {
    pendingNotifyByPage.delete(p);
    notifyMenuPageImmediate(p, {
      immediate: true,
      bustLiveCache,
      bustMatchHistory,
    });
  }, NOTIFY_COALESCE_MS);
  pendingNotifyByPage.set(p, { bustLiveCache, bustMatchHistory, timer });
}

function invalidateListForPage(page: string): void {
  const p = String(page || '').trim();
  invalidateJobsListLiveCache(p);
  if (p === '구인') invalidateGuinJobsListLiveCache();
  else if (p === '구직') invalidateGujikJobsListLiveCache();
  else if (p === '일당') invalidateDailyJobsListLiveCache();
  else if (p === '아르바이트') invalidateAlbaJobsListLiveCache();
  else if (p === ERRAND_SUBPAGE_OR_LIST_CONTEXT || p.includes('심부름'))
    invalidateErrandListLiveCache();
  else if (p === '상품판매' || p === '상품경매' || p === '폐업제품') invalidateAuctionListLiveCache();
}

function invalidateMhForPage(page: string): void {
  const scope = PAGE_TO_MH_SCOPE[String(page || '').trim()];
  if (scope) invalidateJobsMatchHistoryLiveCache(scope);
}

function isDeleteLikeRefreshReason(reason?: string): boolean {
  const r = String(reason || '');
  if (/match[-.]cancel/i.test(r)) return false;
  return /delete|purge|admin\.job\.delete/i.test(r);
}

/**
 * pages 에 지정된 메뉴만 무효화·알림.
 * pages 가 비면 no-op (전 메뉴 폭주 방지).
 */
export function forceJobsDataRefresh(opts: ForceJobsRefreshOpts = {}): void {
  const { pages = [], bustMatchHistory = false, bustRecruitLists = false, reason } = opts;
  if (!pages.length) return;
  tracePerf('jobsRefresh', `${pages.join(',')}|${reason || 'n/a'}`);

  for (const page of pages) {
    if (bustRecruitLists) invalidateListForPage(page);
    if (bustMatchHistory) invalidateMhForPage(page);
    scheduleNotifyMenuPage(page, {
      bustLiveCache: true,
      bustMatchHistory,
    });
  }
}

function shouldSuppressBackgroundRefresh(reason?: string): boolean {
  if (!isBatterySaverEnabled()) return false;
  const r = String(reason || '');
  return r.includes('poll') || r.includes('silent') || r.includes('heartbeat');
}

/** SSE payload 의 menuKey 를 보고 해당 메뉴만 갱신 */
export function forceJobsDataRefreshForMenuKey(menuKey?: string, reason?: string): void {
  if (shouldSuppressBackgroundRefresh(reason)) return;
  tracePerf('jobsRefreshMenu', `${menuKey || '?'}|${reason || 'n/a'}`);
  const mk = String(menuKey || '').trim();
  if (isDeleteLikeRefreshReason(reason)) {
    const page = mk ? MENU_KEY_TO_PAGE[mk] : undefined;
    if (!page) return;
    forceJobsDataRefresh({
      pages: [page],
      bustMatchHistory: true,
      bustRecruitLists: true,
      reason,
    });
    return;
  }
  const page = mk ? MENU_KEY_TO_PAGE[mk] : undefined;
  if (!page) return;
  const mhScope = MENU_KEY_TO_MH_SCOPE[mk];
  if (mhScope) invalidateJobsMatchHistoryLiveCache(mhScope);
  invalidateListForPage(page);
  scheduleNotifyMenuPage(page, { bustLiveCache: true, bustMatchHistory: true });
}

/** 테스트·진단용 — coalesce 대기열 비우기 */
export function flushJobsDataRefreshNotifyForTests(): void {
  for (const [page, pending] of [...pendingNotifyByPage.entries()]) {
    if (pending.timer != null) clearTimeout(pending.timer);
    pendingNotifyByPage.delete(page);
    notifyMenuPageImmediate(page, {
      immediate: true,
      bustLiveCache: pending.bustLiveCache,
      bustMatchHistory: pending.bustMatchHistory,
    });
  }
}
