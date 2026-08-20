/**
 * 아르바이트 — `mobile_jobs_alba` 전용 CRUD·목록 (`/api/alba`).
 * 구인 `guinRepo`·구직 `gujikRepo` 와 동일: 전용 live 캐시 + ifSig 폴링 + POST 직후 prepend.
 */
import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { albaCrudPaths } from '../api/jobsListRouting';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { HTTP_JOB_WRITE_TIMEOUT_MS, MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { offlineStore } from '../storage/offlineStore';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { notifyAlbaListRefresh } from '../alba/albaListRefresh';
import {
  type Job,
  slimJobForOfflineCache,
} from './commonJobUtils';
import {
  mapBackendToFrontend,
  mapApiRowForMatchHistoryList,
} from '../alba/albaJobMapper';
import { mapFrontendToBackend } from '../alba/albaWriteMapper';

export type GetAlbaPostingsOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

const albaLiveListCache = new Map<string, { sig: string; rows: Job[] }>();

function albaOfflineCacheKey(): string {
  return 'offline_jobs_live_alba';
}

export function prependAlbaJobToLiveListCache(job: Job): void {
  const cacheKey = albaOfflineCacheKey();
  const prev = albaLiveListCache.get(cacheKey);
  const base = prev?.rows ?? [];
  const id = String(job.id ?? '').trim();
  const next = id ? [job, ...base.filter((j) => String(j.id) !== id)] : [job, ...base];
  const sig = jobsPollSignature(next as Record<string, unknown>[]);
  albaLiveListCache.set(cacheKey, { sig, rows: next });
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

export function invalidateAlbaJobsListLiveCache(): void {
  albaLiveListCache.delete(albaOfflineCacheKey());
}

function normalizeOpts(opts?: GetAlbaPostingsOpts | AbortSignal): GetAlbaPostingsOpts {
  if (!opts) return {};
  if (typeof AbortSignal !== 'undefined' && opts instanceof AbortSignal) return { signal: opts };
  return opts as GetAlbaPostingsOpts;
}

function isUpstreamUnavailable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return status === 502 || status === 503 || status === 504;
}

function mapAlbaListRows(raw: unknown): Job[] {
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

export const albaRealRepo = {
  getAlbaPostings: async (
    optsOrSignal?: AbortSignal | GetAlbaPostingsOpts,
  ): Promise<Job[]> => {
    const opts = normalizeOpts(optsOrSignal);
    const cacheKey = albaOfflineCacheKey();

    if (opts.bustLiveCache) {
      invalidateAlbaJobsListLiveCache();
    }

    const prev = opts.bustLiveCache ? undefined : albaLiveListCache.get(cacheKey);
    let url = `${albaCrudPaths().create}?_=${Date.now()}`;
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
      const mapped = mapAlbaListRows(data);
      const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
      albaLiveListCache.set(cacheKey, { sig, rows: mapped });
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

  getAlbaListingDetail: async (id: string): Promise<Job> => {
    const raw = await httpClient(albaCrudPaths().detail(String(id)), { method: 'GET' });
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },

  createAlbaListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend({
      ...data,
      page: '아르바이트',
      matchSourcePage: '아르바이트',
    });
    const t0 = Date.now();
    console.log('[albaRepo] createAlbaListing start', { id: body?.id });
    try {
      const raw = await httpClient(albaCrudPaths().create, {
        method: 'POST',
        body: JSON.stringify(body),
        timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
      });
      const mapped = mapBackendToFrontend(
        jobForPublicApiResponse((raw as Record<string, unknown>)?.item ?? raw),
      );
      console.log('[albaRepo] createAlbaListing ok', { id: mapped?.id, ms: Date.now() - t0 });
      invalidateAlbaJobsListLiveCache();
      try {
        prependAlbaJobToLiveListCache(mapped);
      } catch {
        /* ignore cache merge */
      }
      notifyAlbaListRefresh('아르바이트', { immediate: true, bustLiveCache: true });
      return mapped;
    } catch (e) {
      console.error('[albaRepo] createAlbaListing failed', e, { ms: Date.now() - t0 });
      throw e;
    }
  },

  patchAlbaListing: async (id: string, data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend(data);
    const raw = await httpClient(albaCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
    invalidateAlbaJobsListLiveCache();
    notifyAlbaListRefresh('아르바이트', { immediate: true, bustLiveCache: true });
    return mapped;
  },

  deleteAlbaListing: async (id: string): Promise<void> => {
    const sid = String(id || '').trim();
    if (!sid) throw new Error('아르바이트 ID 가 필요합니다.');
    await httpClient(albaCrudPaths().delete(sid), { method: 'DELETE' });
    invalidateAlbaJobsListLiveCache();
    notifyAlbaListRefresh('아르바이트', { immediate: true, bustLiveCache: true });
  },

  getMatchHistories: async (opts?: { signal?: AbortSignal }): Promise<Job[]> => {
    const raw = await httpClient('/alba/matches', { method: 'GET', signal: opts?.signal });
    const list = Array.isArray(raw) ? raw : [];
    return list.map((row) => mapApiRowForMatchHistoryList(row) as Job);
  },
};

export function peekAlbaPostingsForInstantUI(): Job[] | null {
  const live = albaLiveListCache.get(albaOfflineCacheKey());
  if (live?.rows?.length) return live.rows;
  try {
    const cached = offlineStore.get(albaOfflineCacheKey()) as { rows?: Job[] } | null;
    if (Array.isArray(cached?.rows) && cached.rows.length) return cached.rows;
  } catch {
    /* ignore */
  }
  return null;
}
