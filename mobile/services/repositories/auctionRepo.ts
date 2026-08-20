import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import {
  auctionListBasePath,
  jobsListQueryParams,
  auctionCrudPaths,
  useNodeSplitJobsListApi,
} from '../api/jobsListRouting';
import { ENDPOINTS } from '../api/endpoints';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { notifyAuctionListRefresh } from '../auction/auctionListRefresh';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { HTTP_JOB_WRITE_TIMEOUT_MS } from '../../constants/mobileTiming';
import {
  CLOSURE_AUCTION_PAGE_TITLE,
  CLOSURE_PRODUCT_CATEGORY,
} from '../../utils/closureAuctionPage';
import { type Job } from './commonJobUtils';
import { mapBackendToFrontend } from '../auction/auctionJobMapper';
import {
  mapAuctionFieldsToBackend,
  mapFrontendToBackend,
} from '../auction/auctionWriteMapper';
import {
  cacheJobsListOffline,
  jobsLiveListByContext,
  readJobsCacheFallback,
  setJobsLiveListCacheEntry,
} from './jobsListCache';

export type { Job } from './commonJobUtils';

export { mapAuctionFieldsToBackend } from '../auction/auctionWriteMapper';

export const AUCTION_LIST_CONTEXT = CLOSURE_AUCTION_PAGE_TITLE;

const AUCTION_CACHE_CONTEXT = '__auction_list__';

/** ???? ? ?? ? category `????` ?? page/matchSourcePage `????` */
export function isAuctionListingRow(row: unknown): boolean {
  if (!row || typeof row !== 'object') return false;
  const r = row as Record<string, unknown>;
  if ((r as { isMatchHistory?: boolean }).isMatchHistory === true) return false;
  const cat = String(r.category || '').trim();
  if (cat === CLOSURE_PRODUCT_CATEGORY) return true;
  const page = String(r.page || r.matchSourcePage || '').trim();
  return page === CLOSURE_AUCTION_PAGE_TITLE || page === CLOSURE_PRODUCT_CATEGORY;
}

function auctionOfflineCacheKey(): string {
  return `jobs_list_posting_auction_v1`;
}

export type GetAuctionListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

function normalizeGetAuctionListOpts(
  arg?: AbortSignal | GetAuctionListOpts,
): GetAuctionListOpts {
  if (!arg) return {};
  if (typeof AbortSignal !== 'undefined' && arg instanceof AbortSignal) {
    return { signal: arg };
  }
  return arg as GetAuctionListOpts;
}

export function prependAuctionToLiveListCache(job: Job): void {
  const cacheKey = auctionOfflineCacheKey();
  const prev = jobsLiveListByContext.get(cacheKey);
  const base = prev?.rows ?? [];
  const id = String(job.id ?? '').trim();
  const next = id
    ? [job, ...base.filter((j) => String(j.id) !== id)]
    : [job, ...base];
  const sig = jobsPollSignature(next);
  setJobsLiveListCacheEntry(cacheKey, { sig, rows: next });
  cacheJobsListOffline(cacheKey, next);
}

export function invalidateAuctionListLiveCache(): void {
  jobsLiveListByContext.delete(auctionOfflineCacheKey());
}

/** ????? ????API ??? ????�?????????*/
export function peekAuctionListForInstantUI(): Job[] | null {
  const cacheKey = auctionOfflineCacheKey();
  const live = jobsLiveListByContext.get(cacheKey);
  if (live?.rows?.length) return live.rows;
  return readJobsCacheFallback(cacheKey);
}

function normalizeAuctionListingForWrite(data: Partial<Job>): Partial<Job> {
  return {
    ...data,
    type: 'posting',
    category: CLOSURE_PRODUCT_CATEGORY,
    page: CLOSURE_AUCTION_PAGE_TITLE,
    matchSourcePage: CLOSURE_AUCTION_PAGE_TITLE,
    isMatchHistory: false,
  };
}

function mapAuctionFrontendToBackend(data: Partial<Job>): Record<string, unknown> {
  return mapFrontendToBackend(normalizeAuctionListingForWrite(data) as Record<string, unknown>);
}

async function fetchAuctionPostings(
  opts: GetAuctionListOpts,
): Promise<Job[]> {
  const cacheKey = auctionOfflineCacheKey();
  if (opts.bustLiveCache) {
    invalidateAuctionListLiveCache();
  }
  const prev = opts.bustLiveCache ? undefined : jobsLiveListByContext.get(cacheKey);
  const listPath = auctionListBasePath();
  const qs: string[] = [];
  for (const [k, v] of Object.entries(jobsListQueryParams('posting'))) {
    qs.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  }
  if (!opts.bustLiveCache && prev?.sig) {
    qs.push(`ifSig=${encodeURIComponent(prev.sig)}`);
  }
  qs.push(`_=${Date.now()}`);
  const listUrl = `${listPath}?${qs.join('&')}`;

  const fallbackUrl = `${ENDPOINTS.AUCTION.LIST}?_=${Date.now()}`;
  const urls = !useNodeSplitJobsListApi() && listPath !== ENDPOINTS.AUCTION.LIST
    ? [listUrl, fallbackUrl]
    : [listUrl];

  let raw: unknown;
  for (let i = 0; i < urls.length; i++) {
    try {
      raw = await httpClient(urls[i], {
        method: 'GET',
        signal: opts.signal,
        timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
        retry: i === 0,
        returnMeta: true,
        listIfMatch: i === 0 && !opts.bustLiveCache ? prev?.sig : undefined,
      });
      break;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const retriable = status === 502 || status === 503 || status === 504;
      if (i < urls.length - 1 && retriable) continue;
      throw err;
    }
  }
  const meta = raw as HttpClientMetaResult;
  if (meta?.unchanged && prev?.rows && !opts.bustLiveCache) return prev.rows;
  const data = meta?.body ?? raw;
  const list = Array.isArray(data) ? data : (data?.content ?? data?.items ?? []);
  const mapped = list
    .filter((row: unknown) => row && typeof row === 'object')
    .map((row: unknown) =>
      mapBackendToFrontend(jobForPublicApiResponse(row as Record<string, unknown>)),
    )
    .filter((j: Job) => {
      const idOk = j.id != null && String(j.id).trim() !== '';
      const nameOk = !!String((j as { name?: string }).name || '').trim();
      return idOk && nameOk && isAuctionListingRow(j);
    });
  const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
  setJobsLiveListCacheEntry(cacheKey, { sig, rows: mapped });
  cacheJobsListOffline(cacheKey, mapped);
  return mapped;
}

export const auctionRealRepo = {
  /** ?????(??????) ???? ?? */
  getAuctionList: async (
    optsOrSignal?: AbortSignal | GetAuctionListOpts,
  ): Promise<Job[]> => {
    const opts = normalizeGetAuctionListOpts(optsOrSignal);
    try {
      return await fetchAuctionPostings(opts);
    } catch (_error) {
      const cached = readJobsCacheFallback(auctionOfflineCacheKey());
      if (cached) {
        const filtered = cached.filter(isAuctionListingRow);
        if (import.meta.env.DEV) {
          console.warn('[auctionRepo] fetch failed ??using cached auction list');
        }
        return filtered;
      }
      return [];
    }
  },

  getAuctionDetail: async (id: string): Promise<Job> => {
    const crud = auctionCrudPaths();
    const raw = await httpClient(crud.detail(id), { method: 'GET' });
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },


  createAuctionListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapAuctionFrontendToBackend(data);
    const t0 = Date.now();
    console.log('[auctionRepo] createAuctionListing start', { id: body?.id });
    try {
      const raw = await httpClient(auctionCrudPaths().create, {
        method: 'POST',
        body: JSON.stringify(body),
        timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
      });
      const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
      console.log('[auctionRepo] createAuctionListing ok', {
        id: mapped?.id,
        ms: Date.now() - t0,
      });
      try {
        prependAuctionToLiveListCache(mapped);
        notifyAuctionListRefresh(AUCTION_LIST_CONTEXT, { immediate: true, skipSameTabRefetch: true });
      } catch {
        /* ignore */
      }
      return mapped;
    } catch (e) {
      console.error('[auctionRepo] createAuctionListing failed', e, { ms: Date.now() - t0 });
      throw e;
    }
  },

  updateAuctionListing: async (data: Partial<Job>): Promise<Job> => {
    const id = data.id;
    if (!id) throw new Error('Auction listing id required');
    const { id: _omitId, ...rest } = data as Job & Record<string, unknown>;
    const patchBody: Record<string, unknown> = {
      ...rest,
      ...mapAuctionFieldsToBackend(rest),
    };
    const raw = await httpClient(auctionCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(patchBody),
    });
    const merged = raw && typeof raw === 'object' ? raw : { ...data, ...raw };
    return mapBackendToFrontend(jobForPublicApiResponse(merged));
  },

  /** ????�??????�?????????? */
  updateAuctionBidState: async (
    data: Partial<Job> & {
      auctionCurrentPrice?: string;
      auctionInstantPrice?: string;
      auctionParticipantCount?: number;
    },
  ): Promise<Job> => {
    return auctionRealRepo.updateAuctionListing(data);
  },

  deleteAuctionListing: async (id: string | number): Promise<void> => {
    const sid = String(id ?? '').trim();
    if (!sid) throw new Error('Auction listing id required');
    await httpClient(auctionCrudPaths().delete(sid), { method: 'DELETE' });
    invalidateAuctionListLiveCache();
  },
};
