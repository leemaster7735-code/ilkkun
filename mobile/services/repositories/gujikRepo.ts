/**
 * 구직 — `mobile_jobs_search` 전용 CRUD·목록 (`/api/gujik`).
 * 구인 `guinRepo` 와 동일: 전용 live 캐시 + ifSig 폴링 + POST 직후 prepend.
 */
import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { gujikCrudPaths } from '../api/jobsListRouting';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { HTTP_JOB_WRITE_TIMEOUT_MS, MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { offlineStore } from '../storage/offlineStore';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { notifyGujikListRefresh } from '../gujik/gujikListRefresh';
import {
  type Job,
  slimJobForOfflineCache,
} from './commonJobUtils';
import {
  mapBackendToFrontend,
  mapApiRowForMatchHistoryList,
} from '../gujik/gujikJobMapper';
import { mapFrontendToBackend } from '../gujik/gujikWriteMapper';
import { isGujikMenuSegmentRow } from '../gujik/gujikListingVisibility';
import { measureRepoAccess } from '../perf/menuPerfReporter';

export type GetGujikSeekerListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

const gujikLiveListCache = new Map<string, { sig: string; rows: Job[] }>();

function gujikOfflineCacheKey(): string {
  return 'offline_jobs_live_gujik';
}

export function prependGujikJobToLiveListCache(job: Job): void {
  const cacheKey = gujikOfflineCacheKey();
  const prev = gujikLiveListCache.get(cacheKey);
  const base = prev?.rows ?? [];
  const id = String(job.id ?? '').trim();
  const next = id ? [job, ...base.filter((j) => String(j.id) !== id)] : [job, ...base];
  const sig = jobsPollSignature(next as Record<string, unknown>[]);
  gujikLiveListCache.set(cacheKey, { sig, rows: next });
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

export function invalidateGujikJobsListLiveCache(): void {
  gujikLiveListCache.delete(gujikOfflineCacheKey());
}

function normalizeOpts(opts?: GetGujikSeekerListOpts | AbortSignal): GetGujikSeekerListOpts {
  if (!opts) return {};
  if (typeof AbortSignal !== 'undefined' && opts instanceof AbortSignal) return { signal: opts };
  return opts as GetGujikSeekerListOpts;
}

function isUpstreamUnavailable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return status === 502 || status === 503 || status === 504;
}

function mapGujikListRows(raw: unknown): Job[] {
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
    })
    .filter((j: Job) => isGujikMenuSegmentRow(j as Record<string, unknown>));
}

export const gujikRealRepo = {
  getGujikSeekerList: async (
    optsOrSignal?: AbortSignal | GetGujikSeekerListOpts,
  ): Promise<Job[]> => {
    const opts = normalizeOpts(optsOrSignal);
    const cacheKey = gujikOfflineCacheKey();

    if (opts.bustLiveCache) {
      invalidateGujikJobsListLiveCache();
    }

    const prev = opts.bustLiveCache ? undefined : gujikLiveListCache.get(cacheKey);
    let url = `${gujikCrudPaths().create}?_=${Date.now()}`;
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
      const mapped = mapGujikListRows(data);
      const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
      gujikLiveListCache.set(cacheKey, { sig, rows: mapped });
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

  getGujikListingDetail: async (
    id: string,
    opts?: { signal?: AbortSignal; timeout?: number },
  ): Promise<Job> => {
    const raw = await httpClient(gujikCrudPaths().detail(String(id)), {
      method: 'GET',
      signal: opts?.signal,
      timeout: opts?.timeout ?? MOBILE_LIST_FETCH_TIMEOUT_MS,
    });
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },

  createGujikListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend({
      ...data,
      type: 'seeker',
      category: String((data as { category?: string }).category || '구직').trim() || '구직',
      page: '구직',
      matchSourcePage: '구직',
    });
    const t0 = Date.now();
    console.log('[gujikRepo] createGujikListing start', { id: body?.id });
    try {
      const raw = await httpClient(gujikCrudPaths().create, {
        method: 'POST',
        body: JSON.stringify(body),
        timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
      });
      const mapped = mapBackendToFrontend(
        jobForPublicApiResponse((raw as Record<string, unknown>)?.item ?? raw),
      );
      console.log('[gujikRepo] createGujikListing ok', { id: mapped?.id, ms: Date.now() - t0 });
      invalidateGujikJobsListLiveCache();
      try {
        prependGujikJobToLiveListCache(mapped);
      } catch {
        /* ignore */
      }
      notifyGujikListRefresh('구직', { immediate: true, bustLiveCache: true });
      return mapped;
    } catch (e) {
      console.error('[gujikRepo] createGujikListing failed', e, { ms: Date.now() - t0 });
      throw e;
    }
  },

  patchGujikListing: async (id: string, data: Partial<Job>): Promise<Job> => {
    const sid = String(id || '').trim();
    if (!sid) throw new Error('구직 ID 가 필요합니다.');
    const body = mapFrontendToBackend({
      ...data,
      type: 'seeker',
      page: '구직',
      matchSourcePage: '구직',
    });
    const raw = await httpClient(gujikCrudPaths().patch(sid), {
      method: 'PATCH',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
    invalidateGujikJobsListLiveCache();
    notifyGujikListRefresh('구직', { immediate: true, bustLiveCache: true });
    return mapped;
  },

  deleteGujikListing: async (id: string): Promise<void> => {
    const sid = String(id || '').trim();
    if (!sid) throw new Error('구직 ID 가 필요합니다.');
    await httpClient(gujikCrudPaths().delete(sid), { method: 'DELETE' });
    invalidateGujikJobsListLiveCache();
    notifyGujikListRefresh('구직', { immediate: true, bustLiveCache: true });
  },

  getMatchHistories: async (opts?: { signal?: AbortSignal }): Promise<Job[]> => {
    const raw = await httpClient('/gujik/matches', { method: 'GET', signal: opts?.signal });
    const list = Array.isArray(raw) ? raw : [];
    return list.map((row) => mapApiRowForMatchHistoryList(row) as Job);
  },
};

export const gujikRepo = {
  ...gujikRealRepo,
  getGujikSeekerList: (optsOrSignal?: AbortSignal | GetGujikSeekerListOpts) =>
    measureRepoAccess('gujik', 'getGujikSeekerList', () =>
      gujikRealRepo.getGujikSeekerList(optsOrSignal),
    ),
};

export function peekGujikSeekersForInstantUI(): Job[] | null {
  const live = gujikLiveListCache.get(gujikOfflineCacheKey());
  if (live?.rows?.length) return live.rows;
  try {
    const cached = offlineStore.get(gujikOfflineCacheKey()) as { rows?: Job[] } | null;
    if (Array.isArray(cached?.rows) && cached.rows.length) return cached.rows;
  } catch {
    /* ignore */
  }
  return null;
}
