import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { ENDPOINTS } from '../api/endpoints';
import { errandCrudPaths } from '../api/jobsListRouting';
import { MOBILE_LIST_FETCH_TIMEOUT_MS, HTTP_JOB_WRITE_TIMEOUT_MS } from '../../constants/mobileTiming';
import { notifyErrandListRefresh } from '../errand/errandListRefresh';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  errandMatchHistoryStatusForBackendWrite,
  isErrandCategoryRow,
  isErrandIsolationTableOriginRow,
  jobForPublicApiResponse,
} from '@ilkkun/errand-rules';
import { type Job } from './commonJobUtils';
import { mapBackendToFrontend } from '../errand/errandJobMapper';
import {
  mapErrandFieldsToBackend,
  mapFrontendToBackend,
} from '../errand/errandWriteMapper';
import {
  cacheJobsListOffline,
  jobsLiveListByContext,
  readJobsCacheFallback,
  setJobsLiveListCacheEntry,
} from './jobsListCache';

export type { Job } from './commonJobUtils';

export {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  isErrandCategoryRow,
};

export { mapErrandFieldsToBackend } from '../errand/errandWriteMapper';

export const ERRAND_LIST_CONTEXT = ERRAND_SUBPAGE_OR_LIST_CONTEXT;

/** 심부름 원글(비-MH) 행 식별 */
export function isErrandListingRow(row: unknown): boolean {
  if (!row || typeof row !== 'object') return false;
  if ((row as { isMatchHistory?: boolean }).isMatchHistory === true) return false;
  return isErrandIsolationTableOriginRow(row as Record<string, unknown>);
}

/** 목록 context·페이지 제목이 심부름 탭인지 */
export function isErrandListContext(context: string): boolean {
  return isErrandCategoryRow({ category: String(context || '').trim() });
}

function errandOfflineCacheKey(): string {
  return 'jobs_list_posting_errand_v1';
}

export type GetErrandListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
  page?: number;
  limit?: number;
};

export type ErrandListPageResult = {
  items: Job[];
  page: number;
  limit: number;
  hasMore: boolean;
};

export const ERRAND_LIST_PAGE_SIZE = 20;

type ErrandListLiveCache = {
  sig: string;
  page1: Job[];
  extraPages: Job[];
  hasMore: boolean;
  fetchedAt: number;
};

let errandListLiveCache: ErrandListLiveCache | null = null;

function normalizeGetErrandListOpts(
  arg?: AbortSignal | GetErrandListOpts,
): GetErrandListOpts {
  if (!arg) return {};
  if (typeof AbortSignal !== 'undefined' && arg instanceof AbortSignal) {
    return { signal: arg };
  }
  return arg as GetErrandListOpts;
}

export function prependErrandToLiveListCache(job: Job): void {
  const cacheKey = errandOfflineCacheKey();
  const prev = jobsLiveListByContext.get(cacheKey);
  const base =
    prev?.rows ??
    (errandListLiveCache ? flattenErrandLiveCache(errandListLiveCache) : []);
  const id = String(job.id ?? '').trim();
  const next = id
    ? [job, ...base.filter((j) => String(j.id) !== id)]
    : [job, ...base];
  const sig = jobsPollSignature(next);
  setJobsLiveListCacheEntry(cacheKey, { sig, rows: next });
  cacheJobsListOffline(cacheKey, next);
  errandListLiveCache = {
    sig,
    page1: next.slice(0, ERRAND_LIST_PAGE_SIZE),
    extraPages: next.slice(ERRAND_LIST_PAGE_SIZE),
    hasMore: next.length > ERRAND_LIST_PAGE_SIZE,
    fetchedAt: Date.now(),
  };
}

export function invalidateErrandListLiveCache(): void {
  jobsLiveListByContext.delete(errandOfflineCacheKey());
  errandListLiveCache = null;
}

function flattenErrandLiveCache(cache: ErrandListLiveCache): Job[] {
  const seen = new Set<string>();
  const out: Job[] = [];
  for (const row of [...cache.page1, ...cache.extraPages]) {
    const id = String(row.id ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function syncLegacyListCache(rows: Job[], sig: string): void {
  const cacheKey = errandOfflineCacheKey();
  setJobsLiveListCacheEntry(cacheKey, { sig, rows });
  cacheJobsListOffline(cacheKey, rows);
}

/** 심부름 탭 — API 응답 전 캐시·메모리 스냅샷 (메뉴 재진입 즉시 표시) */
export function peekErrandListForInstantUI(): Job[] | null {
  if (errandListLiveCache?.page1?.length) {
    return flattenErrandLiveCache(errandListLiveCache);
  }
  const cacheKey = errandOfflineCacheKey();
  const live = jobsLiveListByContext.get(cacheKey);
  if (live?.rows?.length) return live.rows;
  return readJobsCacheFallback(cacheKey);
}

function normalizeErrandListingForWrite(data: Partial<Job>): Partial<Job> {
  return {
    ...data,
    type: 'posting',
    category: ERRAND_CATEGORY_CANONICAL,
    page: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
    matchSourcePage: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
    employmentType: ERRAND_CATEGORY_CANONICAL,
    isMatchHistory: false,
  };
}

function mapErrandFrontendToBackend(data: Partial<Job>): Record<string, unknown> {
  return mapFrontendToBackend(normalizeErrandListingForWrite(data) as Record<string, unknown>);
}

/** 클라이언트 목록 — 격리 테이블 원글만 (레거시 type 값은 isErrandIsolationTableOriginRow 가 판별) */
function errandListRowClientOk(job: Job): boolean {
  return isErrandListingRow(job);
}

function mapErrandListResponse(data: unknown): ErrandListPageResult {
  if (data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)) {
    const bag = data as {
      items: unknown[];
      page?: number;
      limit?: number;
      hasMore?: boolean;
    };
    const mapped = bag.items
      .filter((row: unknown) => row && typeof row === 'object')
      .map((row: unknown) =>
        mapBackendToFrontend(jobForPublicApiResponse(row as Record<string, unknown>)),
      )
      .filter((j: Job) => {
        const idOk = j.id != null && String(j.id).trim() !== '';
        const nameOk = !!String((j as { name?: string }).name || '').trim();
        return idOk && nameOk && errandListRowClientOk(j);
      });
    return {
      items: mapped,
      page: Math.max(1, Number(bag.page) || 1),
      limit: Math.max(1, Number(bag.limit) || ERRAND_LIST_PAGE_SIZE),
      hasMore: bag.hasMore === true,
    };
  }
  const list = Array.isArray(data) ? data : [];
  const mapped = list
    .filter((row: unknown) => row && typeof row === 'object')
    .map((row: unknown) =>
      mapBackendToFrontend(jobForPublicApiResponse(row as Record<string, unknown>)),
    )
    .filter((j: Job) => {
      const idOk = j.id != null && String(j.id).trim() !== '';
      const nameOk = !!String((j as { name?: string }).name || '').trim();
      return idOk && nameOk && errandListRowClientOk(j);
    });
  return {
    items: mapped,
    page: 1,
    limit: mapped.length || ERRAND_LIST_PAGE_SIZE,
    hasMore: false,
  };
}

async function fetchErrandListPage(opts: GetErrandListOpts): Promise<ErrandListPageResult> {
  const page = Math.max(1, Number(opts.page) || 1);
  const limit = Math.max(1, Number(opts.limit) || ERRAND_LIST_PAGE_SIZE);
  const cacheKey = errandOfflineCacheKey();

  /** bust 는 요청에만 쓰고, 성공 전까지 메모리·오프라인 캐시를 지우지 않음(웹 폴백 시 출발/도착 비움 방지) */
  const prev =
    page === 1 ? jobsLiveListByContext.get(cacheKey) : undefined;
  const prevLive = errandListLiveCache;

  let listUrl = ENDPOINTS.ERRAND.LIST;
  const qs: string[] = [`page=${page}`, `limit=${limit}`];
  if (!opts.bustLiveCache && page === 1 && prev?.sig) {
    qs.push(`ifSig=${encodeURIComponent(prev.sig)}`);
  }
  qs.push(`_=${Date.now()}`);
  listUrl += (listUrl.includes('?') ? '&' : '?') + qs.join('&');

  const raw = await httpClient(listUrl, {
    method: 'GET',
    signal: opts.signal,
    timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
    retry: true,
    returnMeta: true,
    listIfMatch: !opts.bustLiveCache && page === 1 ? prev?.sig : undefined,
  });
  const meta = raw as HttpClientMetaResult;
  if (meta?.unchanged && page === 1 && prev?.rows && !opts.bustLiveCache) {
    const cached = errandListLiveCache;
    return {
      items: prev.rows,
      page: 1,
      limit: ERRAND_LIST_PAGE_SIZE,
      hasMore: cached?.hasMore ?? false,
    };
  }
  const data = meta?.body ?? raw;
  const parsed = mapErrandListResponse(data);

  if (page === 1) {
    const sig = String(meta?.listSig || '').trim() || jobsPollSignature(parsed.items);
    errandListLiveCache = {
      sig,
      page1: parsed.items,
      extraPages: opts.bustLiveCache ? [] : (prevLive?.extraPages ?? []),
      hasMore: parsed.hasMore,
      fetchedAt: Date.now(),
    };
    syncLegacyListCache(flattenErrandLiveCache(errandListLiveCache), sig);
  } else if (errandListLiveCache) {
    const seen = new Set(
      [...errandListLiveCache.page1, ...errandListLiveCache.extraPages].map((r) =>
        String(r.id),
      ),
    );
    const append = parsed.items.filter((r) => !seen.has(String(r.id)));
    errandListLiveCache = {
      ...errandListLiveCache,
      extraPages: [...errandListLiveCache.extraPages, ...append],
      hasMore: parsed.hasMore,
      fetchedAt: Date.now(),
    };
    syncLegacyListCache(
      flattenErrandLiveCache(errandListLiveCache),
      errandListLiveCache.sig,
    );
  }

  return parsed;
}

async function fetchErrandPostings(opts: GetErrandListOpts): Promise<Job[]> {
  const page = await fetchErrandListPage({ ...opts, page: 1, limit: ERRAND_LIST_PAGE_SIZE });
  return page.items;
}

export const errandRealRepo = {
  getErrandList: async (
    optsOrSignal?: AbortSignal | GetErrandListOpts,
  ): Promise<Job[]> => {
    const opts = normalizeGetErrandListOpts(optsOrSignal);
    try {
      return await fetchErrandPostings(opts);
    } catch (_error) {
      const cached = peekErrandListForInstantUI();
      if (cached?.length) {
        if (import.meta.env.DEV) {
          console.warn('[errandRepo] fetch failed — using cached errand list');
        }
        return cached.filter(isErrandListingRow);
      }
      return [];
    }
  },

  getErrandListPage: async (
    optsOrSignal?: AbortSignal | GetErrandListOpts,
  ): Promise<ErrandListPageResult> => {
    const opts = normalizeGetErrandListOpts(optsOrSignal);
    try {
      return await fetchErrandListPage(opts);
    } catch (_error) {
      if ((opts.page ?? 1) === 1) {
        const cached = peekErrandListForInstantUI();
        if (cached?.length) {
          return {
            items: cached.filter(isErrandListingRow).slice(0, ERRAND_LIST_PAGE_SIZE),
            page: 1,
            limit: ERRAND_LIST_PAGE_SIZE,
            hasMore: cached.length > ERRAND_LIST_PAGE_SIZE,
          };
        }
      }
      return { items: [], page: opts.page ?? 1, limit: ERRAND_LIST_PAGE_SIZE, hasMore: false };
    }
  },

  getErrandDetail: async (id: string): Promise<Job> => {
    const raw = await httpClient(ENDPOINTS.ERRAND.DETAIL(id), { method: 'GET' });
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },


  createErrandListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapErrandFrontendToBackend(data);
    const t0 = Date.now();
    console.log('[errandRepo] createErrandListing start', { id: body?.id });
    try {
      const raw = await httpClient(ENDPOINTS.ERRAND.CREATE, {
        method: 'POST',
        body: JSON.stringify(body),
        timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
      });
      const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
      console.log('[errandRepo] createErrandListing ok', {
        id: mapped?.id,
        ms: Date.now() - t0,
      });
      try {
        prependErrandToLiveListCache(mapped);
        notifyErrandListRefresh(ERRAND_LIST_CONTEXT, { immediate: true, bustLiveCache: true });
      } catch {
        /* ignore */
      }
      return mapped;
    } catch (e) {
      console.error('[errandRepo] createErrandListing failed', e, { ms: Date.now() - t0 });
      throw e;
    }
  },

  updateErrandListing: async (data: Partial<Job>): Promise<Job> => {
    const id = data.id;
    if (!id) throw new Error('Errand listing id required');
    const { id: _omitId, ...rest } = data as Job & Record<string, unknown>;
    const patchBody: Record<string, unknown> = {
      ...rest,
      ...mapErrandFieldsToBackend(rest),
    };
    const mhPatchStatus = errandMatchHistoryStatusForBackendWrite(patchBody);
    if (mhPatchStatus != null) patchBody.status = mhPatchStatus;
    const raw = await httpClient(ENDPOINTS.ERRAND.PATCH(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(patchBody),
    });
    const merged =
      raw && typeof raw === 'object'
        ? (raw as Record<string, unknown>)
        : ({ ...data } as Record<string, unknown>);
    return mapBackendToFrontend(jobForPublicApiResponse(merged));
  },

  deleteErrandListing: async (id: string | number): Promise<void> => {
    const sid = String(id ?? '').trim();
    if (!sid) throw new Error('Errand listing id required');
    await httpClient(ENDPOINTS.ERRAND.DELETE(sid), { method: 'DELETE' });
    invalidateErrandListLiveCache();
  },

  /**
   * 심부름 매칭내역(MH)·원글 등 일반 jobs 행 생성 — 심부름 전용(구인 저장소 비의존).
   * 서버는 category=심부름 행을 mobile_jobs_errand 로 격리하므로 generic jobs CRUD 경로를 그대로 사용.
   */
  createErrandJob: async (
    data: Partial<Job>,
    opts?: { skipListRefresh?: boolean },
  ): Promise<Job> => {
    /**
     * 심부름 MH·원글은 반드시 `/api/errand` 로 보내야 서버가 행 종류로 격리 테이블을 결정한다
     * (MH → errand_match, 원글 → errand). `/api/guin` 은 전용 핸들러가 구인 테이블로만 저장해
     * 매칭내역 목록(GET /api/errand/matches)에서 영영 읽히지 않는다.
     */
    const body = mapFrontendToBackend(data as Record<string, unknown>);
    const raw = await httpClient(errandCrudPaths().create, {
      method: 'POST',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
    if (!opts?.skipListRefresh) {
      try {
        notifyErrandListRefresh(ERRAND_LIST_CONTEXT, {
          immediate: true,
          bustLiveCache: true,
        });
      } catch {
        /* ignore cache merge */
      }
    }
    return mapped;
  },

  /** 심부름 MH·원글 행 수정 — 심부름 전용(구인 저장소 비의존) */
  updateErrandJob: async (
    data: Partial<Job>,
    opts?: { skipListRefresh?: boolean },
  ): Promise<Job> => {
    const id = data.id;
    if (!id) throw new Error('Errand job id required');
    const { id: _omitId, ...rest } = data as Job & Record<string, unknown>;
    const raw = await httpClient(errandCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(rest),
    });
    const merged =
      raw && typeof raw === 'object'
        ? (raw as Record<string, unknown>)
        : ({ ...data } as Record<string, unknown>);
    if (!opts?.skipListRefresh) {
      try {
        invalidateErrandListLiveCache();
        notifyErrandListRefresh(ERRAND_LIST_CONTEXT, { immediate: true, bustLiveCache: true });
      } catch {
        /* ignore cache invalidation */
      }
    }
    return mapBackendToFrontend(jobForPublicApiResponse(merged));
  },

  /** 심부름 MH·원글 행 삭제 — 심부름 전용(구인 저장소 비의존) */
  deleteErrandJob: async (id: string | number): Promise<void> => {
    const sid = String(id ?? '').trim();
    if (!sid) throw new Error('Errand job id required');
    await httpClient(errandCrudPaths().delete(sid), { method: 'DELETE' });
    try {
      invalidateErrandListLiveCache();
      notifyErrandListRefresh(ERRAND_LIST_CONTEXT, { immediate: true, bustLiveCache: true });
    } catch {
      /* ignore cache invalidation */
    }
  },
};
