import { offlineStore } from '../storage/offlineStore';
import { applyPublicJobsOutputPipeline } from '@ilkkun/errand-rules';
import { type Job, slimJobForOfflineCache } from './commonJobUtils';

/** 앱·웹 동일 — 오프라인 폴백 유효 시간 */
const JOBS_CACHE_FALLBACK_MS = 30 * 60 * 1000;

/** @deprecated 레거시 통합 MH 키 — 신규는 mhMemKey(menuScope) */
export const JOBS_MH_FULL_MEM_KEY = '__mh_full__';
export const JOBS_MH_FULL_OFFLINE_KEY = 'jobs_list_full_match_history_v1';

/** 메뉴별 MH 메모리·오프라인 키 */
export function mhMemKey(menuScope: string): string {
  const s = String(menuScope || '').trim() || 'shared';
  return `__mh_full_${s}__`;
}

export function mhOfflineKey(menuScope: string): string {
  const s = String(menuScope || '').trim() || 'shared';
  return `jobs_list_full_match_history_${s}_v1`;
}

/** ifSig 폴링 — 메뉴별 context 키만 사용 (다른 메뉴와 공유하지 않음) */
export const jobsLiveListByContext = new Map<string, { sig: string; rows: Job[] }>();

/** 메뉴 방문 누적 시 Map·행 배열 무한 성장 방지 */
export const JOBS_LIVE_LIST_MAX_CONTEXTS = 32;
export const JOBS_LIVE_LIST_MAX_ROWS_PER_CONTEXT = 500;

function trimLiveListRows(rows: Job[]): Job[] {
  if (rows.length <= JOBS_LIVE_LIST_MAX_ROWS_PER_CONTEXT) return rows;
  return rows.slice(0, JOBS_LIVE_LIST_MAX_ROWS_PER_CONTEXT);
}

/** Map 엔트리 상한 — 오래된 context 키부터 제거 */
export function pruneJobsLiveListByContext(maxContexts = JOBS_LIVE_LIST_MAX_CONTEXTS): void {
  while (jobsLiveListByContext.size > maxContexts) {
    const oldest = jobsLiveListByContext.keys().next().value as string | undefined;
    if (!oldest) break;
    jobsLiveListByContext.delete(oldest);
  }
}

export function setJobsLiveListCacheEntry(
  key: string,
  entry: { sig: string; rows: Job[] },
): void {
  const k = String(key || '').trim();
  if (!k) return;
  jobsLiveListByContext.set(k, {
    sig: entry.sig,
    rows: trimLiveListRows(entry.rows),
  });
  pruneJobsLiveListByContext();
}

function jobsCacheFallbackMaxAgeMs(): number {
  return JOBS_CACHE_FALLBACK_MS;
}

export function readJobsCacheFallback(cacheKey: string): Job[] | null {
  const { value, savedAt } = offlineStore.get<Job[]>(cacheKey);
  if (!Array.isArray(value) || value.length === 0) return null;
  const age = savedAt ? Date.now() - savedAt : Infinity;
  if (age > jobsCacheFallbackMaxAgeMs()) return null;
  return applyPublicJobsOutputPipeline(value) as Job[];
}

/**
 * 목록 오프라인·메모리 키 — **context(메뉴명)만** 사용.
 * 전역 getListPagePersistenceLabel() 를 쓰면 다른 메뉴 화면에 있을 때 잘못된 키가 지워짐.
 */
export function jobsOfflineCacheKey(context: string): string {
  const ctx = String(context || '').trim() || '_';
  const wantType = ctx === '구직' ? 'seeker' : 'posting';
  const seg = encodeURIComponent(ctx).slice(0, 80);
  return `jobs_list_${wantType}_${seg}`;
}

/** localStorage 2.5MB 한도 — 목록 폴백용 최소 필드만 저장(이미지·장문 제외) */
const OFFLINE_JOBS_CACHE_MAX_ROWS = 500;

export function cacheJobsListOffline(cacheKey: string, jobs: Job[]): void {
  const rows =
    jobs.length > OFFLINE_JOBS_CACHE_MAX_ROWS ? jobs.slice(0, OFFLINE_JOBS_CACHE_MAX_ROWS) : jobs;
  offlineStore.set(cacheKey, rows.map(slimJobForOfflineCache));
}

/**
 * 해당 메뉴(context) 목록 캐시만 무효화.
 * 다른 메뉴 live Map·오프라인 키는 건드리지 않음.
 */
/** 로그아웃·세션 교체 시 메모리 목록 Map 전체 비우기 */
export function clearAllJobsLiveListCaches(): void {
  jobsLiveListByContext.clear();
}

export function invalidateJobsListLiveCache(context: string): void {
  const ctx = String(context || '').trim();
  if (!ctx) return;
  const cacheKey = jobsOfflineCacheKey(ctx);
  jobsLiveListByContext.delete(cacheKey);
  jobsLiveListByContext.delete(ctx);
  try {
    offlineStore.remove(cacheKey);
  } catch {
    /* ignore */
  }
}

export function prependJobToLiveListCache(context: string, job: Job): void {
  const cacheKey = jobsOfflineCacheKey(context);
  const cache = jobsLiveListByContext.get(cacheKey);
  if (cache) {
    const existingIndex = cache.rows.findIndex((r) => r.id === job.id);
    if (existingIndex >= 0) {
      cache.rows[existingIndex] = job;
    } else {
      cache.rows.unshift(job);
    }
    if (cache.rows.length > JOBS_LIVE_LIST_MAX_ROWS_PER_CONTEXT) {
      cache.rows.length = JOBS_LIVE_LIST_MAX_ROWS_PER_CONTEXT;
    }
  }
}
