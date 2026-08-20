import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { hasStoredMemberSessionToken } from '../api/authToken';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { matchHistoryListPath } from '../api/jobsListRouting';
import { offlineStore } from '../storage/offlineStore';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import {
  type Job,
  mapBackendToFrontend,
  matchHistoryPeekRowId,
} from './commonJobUtils';
const GUIN_LIST_CONTEXTS = ['구인', '구직', '일당', '아르바이트'];
import { peekGujikSeekersForInstantUI } from './gujikRepo';
import { peekGuinPostingsForInstantUI } from './guinRepo';
import { invalidateAuctionListLiveCache, peekAuctionListForInstantUI } from './auctionRepo';
import {
  invalidateErrandListLiveCache,
  isErrandListContext,
  peekErrandListForInstantUI,
} from './errandRepo';
import {
  JOBS_MH_FULL_MEM_KEY,
  JOBS_MH_FULL_OFFLINE_KEY,
  cacheJobsListOffline,
  invalidateJobsListLiveCache,
  jobsLiveListByContext,
  jobsOfflineCacheKey,
  mhMemKey,
  mhOfflineKey,
  readJobsCacheFallback,
  setJobsLiveListCacheEntry,
} from './jobsListCache';

/** 메뉴 스코프 → MH 캐시 키 (미지정 시 레거시 통합 키) */
function resolveMhKeys(menuScope?: string): { mem: string; offline: string } {
  const s = String(menuScope || '').trim();
  if (!s) return { mem: JOBS_MH_FULL_MEM_KEY, offline: JOBS_MH_FULL_OFFLINE_KEY };
  return { mem: mhMemKey(s), offline: mhOfflineKey(s) };
}
import { isClosureAuctionSubPageTitle } from '../../utils/closureAuctionPage';

export type { Job } from './commonJobUtils';

/** @deprecated guinRepo / auctionRepo peek 사용 — 하위 호환 */
export function peekJobsListForInstantUI(context: string): Job[] | null {
  const t = String(context || '').trim();
  if (isClosureAuctionSubPageTitle(t) || t === '폐업제품') {
    return peekAuctionListForInstantUI();
  }
  if (isErrandListContext(t)) {
    return peekErrandListForInstantUI();
  }
  if (t.includes('매칭') || t === '이용 내역') {
    const live = jobsLiveListByContext.get(JOBS_MH_FULL_MEM_KEY);
    if (live?.rows?.length) return live.rows;
    return readJobsCacheFallback(JOBS_MH_FULL_OFFLINE_KEY);
  }
  if (t === '구직') {
    return peekGujikSeekersForInstantUI();
  }
  if (t === '구인') {
    return peekGuinPostingsForInstantUI();
  }
  return [];
}

/**
 * 매칭내역 캐시 무효화.
 * @param menuScope 메뉴 id(guin|gujik|…) — 있으면 해당 메뉴 MH만. 없으면 레거시 통합 키만.
 */
export function invalidateJobsMatchHistoryLiveCache(menuScope?: string): void {
  const { mem, offline } = resolveMhKeys(menuScope);
  jobsLiveListByContext.delete(mem);
  try {
    offlineStore.remove(offline);
  } catch {
    /* ignore */
  }
}

const MENU_MH_SCOPES = [
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
] as const;

/** 전역 강제 새로고침 전용 — 메뉴별 캐시를 각각 지움(한 키로 몰아쓰지 않음) */
export function invalidateAllJobsListCachesForRefresh(): void {
  for (const ctx of GUIN_LIST_CONTEXTS) {
    invalidateJobsListLiveCache(ctx);
  }
  invalidateAuctionListLiveCache();
  invalidateErrandListLiveCache();
  invalidateJobsMatchHistoryLiveCache();
  for (const scope of MENU_MH_SCOPES) {
    invalidateJobsMatchHistoryLiveCache(scope);
  }
  for (const ctx of ['아르바이트', '부동산'] as const) {
    invalidateJobsListLiveCache(ctx);
  }
}

/** match-confirm 직전 peek 스냅샷 — 서버 실패 시 롤백용 */
export function snapshotJobsMatchHistoryPeekCache(menuScope?: string): Job[] | null {
  const { mem, offline } = resolveMhKeys(menuScope);
  const live = jobsLiveListByContext.get(mem);
  if (live?.rows?.length) return [...live.rows];
  const off = readJobsCacheFallback(offline);
  return off?.length ? [...off] : null;
}

/** 낙관적 매칭 실패 시 peek 캐시 복원(없으면 무효화) */
export function rollbackJobsMatchHistoryPeekCache(
  snapshot: Job[] | null,
  menuScope?: string,
): void {
  const { mem, offline } = resolveMhKeys(menuScope);
  if (!snapshot?.length) {
    invalidateJobsMatchHistoryLiveCache(menuScope);
    return;
  }
  const sig = `rollback_${Date.now()}`;
  setJobsLiveListCacheEntry(mem, { sig, rows: snapshot });
  try {
    cacheJobsListOffline(offline, snapshot);
  } catch {
    /* ignore */
  }
}

/** 매칭 취소·삭제 — peek 캐시에서 MH 행 제거(목록 「구인중」 즉시 반영) */
export function removeJobsMatchHistoryPeekRows(
  removeIds: Iterable<string>,
  menuScope?: string,
): void {
  const removeSet = new Set<string>();
  for (const raw of removeIds) {
    const s = String(raw || '').trim();
    if (!s) continue;
    removeSet.add(s);
    const base = s.endsWith('__own') ? s.slice(0, -'__own'.length) : s;
    if (base) {
      removeSet.add(base);
      removeSet.add(`${base}__own`);
    }
  }
  if (!removeSet.size) return;
  const { mem, offline } = resolveMhKeys(menuScope);
  const existing =
    jobsLiveListByContext.get(mem)?.rows ?? readJobsCacheFallback(offline) ?? [];
  if (!existing.length) return;
  const kept = existing.filter((j) => {
    const id = matchHistoryPeekRowId(j);
    return id && !removeSet.has(id);
  });
  if (kept.length === existing.length) return;
  const sig = `purge_${Date.now()}`;
  setJobsLiveListCacheEntry(mem, { sig, rows: kept });
  try {
    cacheJobsListOffline(offline, kept);
  } catch {
    /* ignore */
  }
}

/** 매칭 신청 직후 — 해당 메뉴 MH peek 에만 신규 행 병합 */
export function seedJobsMatchHistoryPeekCache(mhRows: Job[], menuScope?: string): void {
  const incoming = mhRows.filter(
    (j) => (j as { isMatchHistory?: boolean }).isMatchHistory === true,
  );
  if (!incoming.length) return;
  const { mem, offline } = resolveMhKeys(menuScope);
  const existing =
    jobsLiveListByContext.get(mem)?.rows ?? readJobsCacheFallback(offline) ?? [];
  const incomingIds = new Set(incoming.map(matchHistoryPeekRowId).filter(Boolean));
  const kept = existing.filter((j) => {
    const id = matchHistoryPeekRowId(j);
    return id && !incomingIds.has(id);
  });
  const merged = [...incoming, ...kept];
  const sig = `local_${Date.now()}`;
  setJobsLiveListCacheEntry(mem, { sig, rows: merged });
  try {
    cacheJobsListOffline(offline, merged);
  } catch {
    /* ignore */
  }
}

/**
 * 매칭내역 전용 저장소 — `matchRepo.ts` 분리 예정.
 * 구인·구직·일당·아르바이트는 `guinRepo` 사용.
 */
export const jobsRealRepo = {
  /**
   * 매칭내역 전용: `GET /jobs/matches` 한 번으로 전체 행 수신 후 **type(posting/seeker) 필터 없이** 매핑.
   * (구인·구직을 각각 `getJobsList`로 부르면 `wantType` 필터에 걸려 `type` 누락·비정규 MH 행이 빠질 수 있음)
   */
  getJobsFullListForMatchHistory: async (
    signal?: AbortSignal,
    opts?: {
      bustLiveCache?: boolean;
      /** 메뉴 스코프 — 캐시·서버 sourcePage 필터 */
      menuScope?: string;
      sourcePage?: string;
      matchMenuKey?: string;
    },
  ): Promise<Job[]> => {
    /** 매칭내역은 회원 세션 전용 — 미로그인이면 요청 자체를 생략(401 콘솔 노이즈 방지) */
    if (!hasStoredMemberSessionToken()) return [];
    const { mem: memKey, offline: cacheKey } = resolveMhKeys(opts?.menuScope);
    if (opts?.bustLiveCache) {
      jobsLiveListByContext.delete(memKey);
      try {
        offlineStore.remove(cacheKey);
      } catch {
        /* ignore */
      }
    }
    const prev = jobsLiveListByContext.get(memKey);
    let listUrl = matchHistoryListPath();
    const qs: string[] = [];
    if (prev?.sig && !opts?.bustLiveCache) {
      qs.push(`ifSig=${encodeURIComponent(prev.sig)}`);
    }
    const sourcePage = String(opts?.sourcePage || '').trim();
    if (sourcePage) qs.push(`sourcePage=${encodeURIComponent(sourcePage)}`);
    const matchMenuKey = String(opts?.matchMenuKey || '').trim();
    if (matchMenuKey) qs.push(`matchMenuKey=${encodeURIComponent(matchMenuKey)}`);
    qs.push(`_=${Date.now()}`);
    listUrl += `?${qs.join('&')}`;
    try {
      const raw = await httpClient(listUrl, {
        method: 'GET',
        signal,
        timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
        retry: true,
        returnMeta: true,
        listIfMatch: !opts?.bustLiveCache ? prev?.sig : undefined,
      });
      const meta = raw as HttpClientMetaResult;
      if (meta?.unchanged && prev?.rows) return prev.rows;
      const data = meta?.body ?? raw;
      const list = Array.isArray(data) ? data : (data?.content ?? data?.items ?? []);
      const mapped = list
        .filter((row: unknown) => row && typeof row === 'object')
        .map((row: unknown) =>
          mapBackendToFrontend(jobForPublicApiResponse(row as Record<string, unknown>)),
        )
        .filter((j: Job) => {
          const idOk = j.id != null && String(j.id).trim() !== '';
          return idOk;
        });
      const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
      setJobsLiveListCacheEntry(memKey, { sig, rows: mapped });
      cacheJobsListOffline(cacheKey, mapped);
      return mapped;
    } catch (error) {
      const status = (error as { status?: number })?.status;
      const code = (error as { code?: string })?.code;
      /** 미로그인·세션 만료 — 매칭내역은 빈 목록(구인 getMatchHistories 와 동일) */
      if (status === 401 || code === 'AUTH_TOKEN_MISSING') {
        return [];
      }
      const cached = readJobsCacheFallback(cacheKey);
      if (cached) {
        if (import.meta.env.DEV) {
          console.warn('Jobs full-list fetch failed — using cached list');
        }
        return cached;
      }
      return [];
    }
  },
};

/** @deprecated guinRepo.invalidateJobsListLiveCache — 하위 호환 re-export */
export { invalidateJobsListLiveCache } from './jobsListCache';
