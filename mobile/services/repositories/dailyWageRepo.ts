/**
 * 일당 — `mobile_jobs_daily` 전용 CRUD·목록 (`/api/daily`).
 * 구인 `guinRepo`·구직 `gujikRepo` 와 동일: 전용 live 캐시 + ifSig 폴링 + POST 직후 prepend.
 */
import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { dailyWageCrudPaths } from '../api/jobsListRouting';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { HTTP_JOB_WRITE_TIMEOUT_MS, MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { offlineStore } from '../storage/offlineStore';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { notifyDailyListRefresh } from '../daily/dailyListRefresh';
import {
  type Job,
  slimJobForOfflineCache,
} from './commonJobUtils';
import {
  mapBackendToFrontend,
  mapApiRowForMatchHistoryList,
} from '../daily/dailyJobMapper';
import { mapFrontendToBackend } from '../daily/dailyWriteMapper';

export type GetDailyWageListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

const dailyLiveListCache = new Map<string, { sig: string; rows: Job[] }>();

function dailyOfflineCacheKey(): string {
  return 'offline_jobs_live_daily';
}

export function prependDailyJobToLiveListCache(job: Job): void {
  const cacheKey = dailyOfflineCacheKey();
  const prev = dailyLiveListCache.get(cacheKey);
  const base = prev?.rows ?? [];
  const id = String(job.id ?? '').trim();
  const next = id ? [job, ...base.filter((j) => String(j.id) !== id)] : [job, ...base];
  const sig = jobsPollSignature(next as Record<string, unknown>[]);
  dailyLiveListCache.set(cacheKey, { sig, rows: next });
  try {
    offlineStore.set(cacheKey, {
      version: 2,
      timestamp: Date.now(),
      rows: next.map(slimJobForOfflineCache),
    });
  } catch {
    /* ignore */
  }
}

export function invalidateDailyJobsListLiveCache(): void {
  dailyLiveListCache.delete(dailyOfflineCacheKey());
}

function normalizeOpts(opts?: GetDailyWageListOpts | AbortSignal): GetDailyWageListOpts {
  if (!opts) return {};
  if (typeof AbortSignal !== 'undefined' && opts instanceof AbortSignal) return { signal: opts };
  return opts as GetDailyWageListOpts;
}

function isUpstreamUnavailable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return status === 502 || status === 503 || status === 504;
}

function mapDailyListRows(raw: unknown): Job[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .filter((row: unknown) => row && typeof row === 'object')
    .map((row: unknown) =>
      mapBackendToFrontend(jobForPublicApiResponse(row as Record<string, unknown>)),
    )
    .filter((j: Job) => {
      const idOk = j.id != null && String(j.id).trim() !== '';
      const nameOk = !!String((j as { name?: string }).name || '').trim();
      return idOk && nameOk && (j as { isMatchHistory?: boolean }).isMatchHistory !== true;
    });
}

export const dailyWageRealRepo = {
  getDailyWageList: async (
    optsOrSignal?: AbortSignal | GetDailyWageListOpts,
  ): Promise<Job[]> => {
    const opts = normalizeOpts(optsOrSignal);
    const cacheKey = dailyOfflineCacheKey();

    if (opts.bustLiveCache) {
      invalidateDailyJobsListLiveCache();
    }

    const prev = opts.bustLiveCache ? undefined : dailyLiveListCache.get(cacheKey);
    let url = `${dailyWageCrudPaths().create}?_=${Date.now()}`;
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
      if ((meta as { __notModified?: boolean }).__notModified === true && prev?.rows) {
        return prev.rows;
      }
      const data = meta?.body ?? raw;
      const mapped = mapDailyListRows(data);
      const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
      dailyLiveListCache.set(cacheKey, { sig, rows: mapped });
      try {
        const slimRows = mapped.length > 500 ? mapped.slice(0, 500) : mapped;
        offlineStore.set(cacheKey, {
          version: 2,
          timestamp: Date.now(),
          rows: slimRows.map(slimJobForOfflineCache),
        });
      } catch {
        /* ignore */
      }
      return mapped;
    } catch (err: unknown) {
      if (isUpstreamUnavailable(err) && prev?.rows?.length) {
        return prev.rows;
      }
      const status = (err as { status?: number; code?: string })?.status;
      const code = (err as { code?: string })?.code;
      if (status === 401 || code === 'AUTH_TOKEN_MISSING') {
        if (prev?.rows?.length) return prev.rows;
        try {
          const cached = offlineStore.get(cacheKey) as { rows?: Job[] } | null;
          if (Array.isArray(cached?.rows) && cached.rows.length > 0) {
            return cached.rows;
          }
        } catch {
          /* ignore */
        }
      }
      return [];
    }
  },

  getDailyWageListingDetail: async (
    id: string,
    opts?: { signal?: AbortSignal; timeout?: number },
  ): Promise<Job> => {
    const raw = await httpClient(dailyWageCrudPaths().detail(String(id)), {
      method: 'GET',
      signal: opts?.signal,
      timeout: opts?.timeout ?? MOBILE_LIST_FETCH_TIMEOUT_MS,
    });
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },

  createDailyWageListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend({
      ...data,
      page: '일당',
      matchSourcePage: '일당',
    });
    const raw = await httpClient(dailyWageCrudPaths().create, {
      method: 'POST',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(
      jobForPublicApiResponse((raw as Record<string, unknown>)?.item ?? raw),
    );
    invalidateDailyJobsListLiveCache();
    try {
      prependDailyJobToLiveListCache(mapped);
    } catch {
      /* ignore cache merge */
    }
    notifyDailyListRefresh('일당', { immediate: true, bustLiveCache: true });
    return mapped;
  },

  patchDailyWageListing: async (id: string, data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend(data);
    const raw = await httpClient(dailyWageCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
    invalidateDailyJobsListLiveCache();
    notifyDailyListRefresh('일당', { immediate: true, bustLiveCache: true });
    return mapped;
  },

  deleteDailyWageListing: async (id: string): Promise<void> => {
    const sid = String(id || '').trim();
    if (!sid) throw new Error('일당 ID 가 필요합니다.');
    await httpClient(dailyWageCrudPaths().delete(sid), { method: 'DELETE' });
    invalidateDailyJobsListLiveCache();
    notifyDailyListRefresh('일당', { immediate: true, bustLiveCache: true });
  },

  getMatchHistories: async (opts?: { signal?: AbortSignal }): Promise<Job[]> => {
    const raw = await httpClient('/daily/matches', { method: 'GET', signal: opts?.signal });
    const list = Array.isArray(raw) ? raw : [];
    return list.map((row) => mapApiRowForMatchHistoryList(row) as Job);
  },
};

export function peekDailyPostingsForInstantUI(): Job[] | null {
  const live = dailyLiveListCache.get(dailyOfflineCacheKey());
  if (live?.rows?.length) return live.rows;
  try {
    const cached = offlineStore.get(dailyOfflineCacheKey()) as { rows?: Job[] } | null;
    if (Array.isArray(cached?.rows) && cached.rows.length) return cached.rows;
  } catch {
    /* ignore */
  }
  return null;
}
