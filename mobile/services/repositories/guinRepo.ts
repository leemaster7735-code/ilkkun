import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { hasStoredMemberSessionToken } from '../api/authToken';
import { jobsCrudPaths } from '../api/jobsListRouting';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { HTTP_JOB_WRITE_TIMEOUT_MS, MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { offlineStore } from '../storage/offlineStore';
import { notifyGuinListRefresh } from '../guin/guinListRefresh';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { invalidateJobsMatchHistoryLiveCache } from './jobsRepo';
import {
  type Job,
  slimJobForOfflineCache,
} from './commonJobUtils';
import {
  mapBackendToFrontend,
  mapApiRowForMatchHistoryList,
} from '../guin/guinJobMapper';
import { mapFrontendToBackend } from '../guin/guinWriteMapper';
import { measureRepoAccess } from '../perf/menuPerfReporter';

export interface GuinJob {
  id: string;
  category: string;
  type: string;
  page?: string;
  matchSourcePage?: string;
  payType?: string;
  pay?: number;
  [key: string]: any;
}

export type GetGuinJobsListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

// Caching mechanisms specifically for Guin
const guinLiveListCache = new Map<string, { sig: string; rows: GuinJob[] }>();

function guinOfflineCacheKey(): string {
  return 'offline_jobs_live_guin';
}

export function prependGuinJobToLiveListCache(job: GuinJob): void {
  const cacheKey = guinOfflineCacheKey();
  const prev = guinLiveListCache.get(cacheKey);
  const base = prev?.rows ?? [];
  const id = String(job.id ?? '').trim();
  const next = id ? [job, ...base.filter((j) => String(j.id) !== id)] : [job, ...base];
  const sig = jobsPollSignature(next as any);
  guinLiveListCache.set(cacheKey, { sig, rows: next });
  
  try {
    offlineStore.set(cacheKey, {
      version: 2,
      timestamp: Date.now(),
      rows: next.map(slimJobForOfflineCache as (j: GuinJob) => any),
    });
  } catch (_e) {
    /* ignore */
  }
}

export function invalidateGuinJobsListLiveCache(): void {
  guinLiveListCache.delete(guinOfflineCacheKey());
}

export function clearGuinOfflineListCache(): void {
  invalidateGuinJobsListLiveCache();
  try {
    offlineStore.remove(guinOfflineCacheKey());
  } catch {
    /* ignore */
  }
}

function isUpstreamUnavailable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return status === 502 || status === 503 || status === 504;
}

function isListFetchSoftFail(err: unknown): boolean {
  if (isUpstreamUnavailable(err)) return true;
  if (err instanceof Error && err.message === 'Request Timeout') return true;
  const code = String((err as { code?: string })?.code || '').trim();
  return code === 'ECONNABORTED' || code === 'ETIMEDOUT';
}

function readGuinOfflineRows(cacheKey: string): GuinJob[] {
  try {
    const cached = offlineStore.get(cacheKey) as { rows?: GuinJob[] } | null;
    if (Array.isArray(cached?.rows) && cached.rows.length > 0) {
      return cached.rows;
    }
  } catch {
    /* ignore */
  }
  return [];
}

let guinListFetchInFlight: Promise<GuinJob[]> | null = null;
let guinListFetchInFlightKey = '';

export const guinRealRepo = {
  getJobsList: async (
    contextOrOpts?: string | AbortSignal | GetGuinJobsListOpts,
    maybeOpts?: GetGuinJobsListOpts,
  ): Promise<GuinJob[]> => {
    // Support both: getJobsList({ bustLiveCache: true }) and getJobsList('구인', { bustLiveCache: true })
    const rawOpts = maybeOpts !== undefined ? maybeOpts : contextOrOpts;
    let opts: GetGuinJobsListOpts = {};
    if (rawOpts instanceof AbortSignal) {
      opts = { signal: rawOpts };
    } else if (rawOpts && typeof rawOpts === 'object') {
      opts = rawOpts as GetGuinJobsListOpts;
    }
    const cacheKey = guinOfflineCacheKey();

    if (opts.bustLiveCache) {
      clearGuinOfflineListCache();
    }

    const prev = opts.bustLiveCache ? undefined : guinLiveListCache.get(cacheKey);
    const fetchKey = `${opts.bustLiveCache ? 'bust' : 'soft'}:${prev?.sig || 'none'}`;
    if (guinListFetchInFlight && guinListFetchInFlightKey === fetchKey) {
      return guinListFetchInFlight;
    }
    guinListFetchInFlightKey = fetchKey;

    guinListFetchInFlight = (async () => {
    let url = `/guin?_=${Date.now()}`;
    if (prev?.sig && !opts.bustLiveCache) {
      url += `&ifSig=${encodeURIComponent(prev.sig)}`;
    }

    try {
      const raw = await httpClient(url, {
        method: 'GET',
        signal: opts.signal,
        timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
        retry: true,
        returnMeta: true,
        listIfMatch: !opts.bustLiveCache ? prev?.sig : undefined,
      });
      const meta = raw as HttpClientMetaResult;
      if (meta?.unchanged && prev?.rows && !opts.bustLiveCache) {
        return prev.rows;
      }
      if (raw === null && prev?.rows?.length && !opts.bustLiveCache) {
        return prev.rows;
      }
      if ((meta as { __notModified?: boolean }).__notModified === true && prev?.rows) {
        return prev.rows;
      }

      const data = meta?.body ?? raw;
      const rows = Array.isArray(data) ? (data as GuinJob[]) : [];
      const sig = String(meta?.listSig || '').trim() || jobsPollSignature(rows as any);
      guinLiveListCache.set(cacheKey, { sig, rows });

      if (rows.length > 0) {
        try {
          const slimRows = rows.length > 500 ? rows.slice(0, 500) : rows;
          offlineStore.set(cacheKey, {
            version: 2,
            timestamp: Date.now(),
            rows: slimRows.map(slimJobForOfflineCache as (j: GuinJob) => any),
          });
        } catch (_e) {
          /* ignore */
        }
      }
      
      return rows;
    } catch (err: unknown) {
      if (isListFetchSoftFail(err)) {
        if (prev?.rows?.length) return prev.rows;
        const offline = readGuinOfflineRows(cacheKey);
        if (offline.length) return offline;
      }
      const status = (err as { status?: number; code?: string })?.status;
      const code = (err as { code?: string })?.code;
      if (status === 401 || code === 'AUTH_TOKEN_MISSING') {
        if (prev?.rows?.length) return prev.rows;
        const offline = readGuinOfflineRows(cacheKey);
        if (offline.length) return offline;
      }
      throw err;
    }
    })().finally(() => {
      guinListFetchInFlight = null;
      guinListFetchInFlightKey = '';
    });

    return guinListFetchInFlight;
  },

  clearOfflineCache: (): number => {
    clearGuinOfflineListCache();
    return 1;
  },

  getGuinListingDetail: async (
    id: string,
    opts?: { signal?: AbortSignal; timeout?: number },
  ): Promise<GuinJob> => {
    const raw = await httpClient(jobsCrudPaths().detail(String(id)), {
      method: 'GET',
      signal: opts?.signal,
      timeout: opts?.timeout ?? MOBILE_LIST_FETCH_TIMEOUT_MS,
    });
    return mapBackendToFrontend(jobForPublicApiResponse(raw)) as GuinJob;
  },

  getJobById: async (id: string, opts?: { signal?: AbortSignal }): Promise<GuinJob> => {
    return guinRealRepo.getGuinListingDetail(id, { signal: opts?.signal });
  },

  /** @deprecated `getGuinListingDetail` 사용 */
  getJobDetail: async (id: string, opts?: { signal?: AbortSignal }): Promise<GuinJob> => {
    return guinRealRepo.getGuinListingDetail(id, { signal: opts?.signal });
  },

  /** 회원 세션 전용 — 미로그인·만료 시 빈 배열(목록 카드는 원글만 표시) */
  getMatchHistories: async (opts?: { signal?: AbortSignal }): Promise<GuinJob[]> => {
    if (!hasStoredMemberSessionToken()) return [];
    try {
      const raw = await httpClient(`/guin/matches`, { method: 'GET', signal: opts?.signal });
      const list = Array.isArray(raw) ? raw : [];
      return list.map((row) => mapApiRowForMatchHistoryList(row) as GuinJob);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      const code = (err as { code?: string })?.code;
      if (status === 401 || code === 'AUTH_TOKEN_MISSING') return [];
      throw err;
    }
  },

  createJob: async (data: Partial<GuinJob>): Promise<GuinJob> => {
    const body = mapFrontendToBackend({
      ...data,
      type: 'posting',
      page: '구인',
      matchSourcePage: '구인',
      category: String((data as { category?: string }).category || '구인').trim() || '구인',
    });
    const raw = await httpClient(jobsCrudPaths().create, {
      method: 'POST',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const itemRaw = (raw as Record<string, unknown>)?.item ?? raw;
    const mapped = mapBackendToFrontend(
      jobForPublicApiResponse(itemRaw as Record<string, unknown>),
    ) as GuinJob;
    /** create 응답이 schedule 필드를 빼도 요청 body·원본 데이터 유지 */
    const merged: GuinJob = {
      ...data,
      ...mapped,
      id: String((mapped as any)?.id ?? (data as any)?.id ?? '').trim() || mapped.id,
      commuteImmediate: (mapped as any).commuteImmediate ?? (data as any).commuteImmediate,
      commuteNegotiable: (mapped as any).commuteNegotiable ?? (data as any).commuteNegotiable,
      commuteStartDate: (mapped as any).commuteStartDate ?? (data as any).commuteStartDate,
      commuteEndDate: (mapped as any).commuteEndDate ?? (data as any).commuteEndDate,
      interviewStartDate: (mapped as any).interviewStartDate ?? (data as any).interviewStartDate,
      interviewEndDate: (mapped as any).interviewEndDate ?? (data as any).interviewEndDate,
      interviewTime: (mapped as any).interviewTime ?? (data as any).interviewTime,
      interviewHireAfter: (mapped as any).interviewHireAfter ?? (data as any).interviewHireAfter,
      postingScheduleType: (mapped as any).postingScheduleType ?? (data as any).postingScheduleType,
      payType: (data as any).payType || (mapped as any).payType,
      payAmount: (data as any).payAmount || (mapped as any).payAmount,
    };
    invalidateGuinJobsListLiveCache();
    invalidateJobsMatchHistoryLiveCache('guin');
    try {
      prependGuinJobToLiveListCache(merged);
    } catch {
      /* ignore */
    }
    notifyGuinListRefresh('구인', { immediate: true, bustLiveCache: true, bustMatchHistory: true });
    return merged;
  },

  updateJob: async (id: string, data: Partial<GuinJob>): Promise<GuinJob> => {
    const body = mapFrontendToBackend(data);
    const raw = await httpClient(jobsCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw)) as GuinJob;
    invalidateGuinJobsListLiveCache();
    invalidateJobsMatchHistoryLiveCache('guin');
    notifyGuinListRefresh('구인', { immediate: true, bustLiveCache: true, bustMatchHistory: true });
    return mapped;
  },

  deleteJob: async (id: string): Promise<void> => {
    await httpClient(jobsCrudPaths().delete(String(id)), { method: 'DELETE' });
    invalidateGuinJobsListLiveCache();
    invalidateJobsMatchHistoryLiveCache('guin');
    notifyGuinListRefresh('구인', { immediate: true, bustLiveCache: true, bustMatchHistory: true });
  },
};

export const guinRepo = {
  ...guinRealRepo,
  getJobsList: (
    contextOrOpts?: string | AbortSignal | GetGuinJobsListOpts,
    maybeOpts?: GetGuinJobsListOpts,
  ) =>
    measureRepoAccess('guin', 'getJobsList', () =>
      guinRealRepo.getJobsList(contextOrOpts, maybeOpts),
    ),
};

export function peekGuinPostingsForInstantUI(): GuinJob[] | null {
  const live = guinLiveListCache.get(guinOfflineCacheKey());
  if (live?.rows?.length) return live.rows;
  try {
    const cached = offlineStore.get(guinOfflineCacheKey()) as { rows?: GuinJob[] } | null;
    if (Array.isArray(cached?.rows) && cached.rows.length) return cached.rows;
  } catch {
    /* ignore */
  }
  return null;
}
