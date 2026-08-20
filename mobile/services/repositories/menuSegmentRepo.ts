/**
 * @deprecated 운영 기본 흐름은 `guinRepo` + `jobsListRouting` (`GET /api/jobs`) 입니다.
 * `VITE_USE_NODE_SPLIT_JOBS_API=1` 또는 레거시 도구에서만 사용.
 * 부동산·점포임대·아르바이트 등 PG 격리 테이블 전용 목록 API.
 * (`GET /api/guin` 은 recruit 테이블만 narrow-read — 이 메뉴들은 전용 경로 사용)
 */
import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { ENDPOINTS } from '../api/endpoints';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { type Job } from './commonJobUtils';
import { mapBackendToFrontend as mapAlba } from '../alba/albaJobMapper';
import { mapBackendToFrontend as mapDaily } from '../daily/dailyJobMapper';
import { mapBackendToFrontend as mapGujik } from '../gujik/gujikJobMapper';
import { mapBackendToFrontend as mapStore } from '../storeTransfer/storeTransferJobMapper';
import {
  cacheJobsListOffline,
  jobsLiveListByContext,
  jobsOfflineCacheKey,
  readJobsCacheFallback,
  setJobsLiveListCacheEntry,
} from './jobsListCache';

export type MenuSegmentListKey = 'alba' | 'daily' | 'gujik' | 'storeTransfer';

const LIST_PATH: Record<MenuSegmentListKey, string> = {
  alba: ENDPOINTS.ALBA.LIST,
  daily: ENDPOINTS.DAILY_WAGE.LIST,
  gujik: ENDPOINTS.GUJIK.LIST,
  storeTransfer: ENDPOINTS.STORE_TRANSFER.LIST,
};

const CACHE_CONTEXT: Record<MenuSegmentListKey, string> = {
  alba: '아르바이트',
  daily: '일당',
  gujik: '구직',
  storeTransfer: '부동산',
};

function mapSegmentRow(segment: MenuSegmentListKey, row: Record<string, unknown>): Job {
  const publicRow = jobForPublicApiResponse(row);
  if (segment === 'alba') return mapAlba(publicRow);
  if (segment === 'daily') return mapDaily(publicRow);
  if (segment === 'gujik') return mapGujik(publicRow);
  return mapStore(publicRow);
}

export type GetMenuSegmentListOpts = {
  signal?: AbortSignal;
  bustLiveCache?: boolean;
};

function normalizeOpts(arg?: AbortSignal | GetMenuSegmentListOpts): GetMenuSegmentListOpts {
  if (!arg) return {};
  if (typeof AbortSignal !== 'undefined' && arg instanceof AbortSignal) {
    return { signal: arg };
  }
  return arg as GetMenuSegmentListOpts;
}

export async function fetchMenuSegmentList(
  segment: MenuSegmentListKey,
  opts: GetMenuSegmentListOpts,
): Promise<Job[]> {
  const cacheKey = jobsOfflineCacheKey(CACHE_CONTEXT[segment]);
  if (opts.bustLiveCache) {
    jobsLiveListByContext.delete(cacheKey);
  }
  const prev = opts.bustLiveCache ? undefined : jobsLiveListByContext.get(cacheKey);
  const path = LIST_PATH[segment];
  const qs: string[] = [];
  if (!opts.bustLiveCache && prev?.sig) {
    qs.push(`ifSig=${encodeURIComponent(prev.sig)}`);
  }
  qs.push(`_=${Date.now()}`);
  const listUrl = `${path}?${qs.join('&')}`;
  try {
    const raw = await httpClient(listUrl, {
      method: 'GET',
      signal: opts.signal,
      timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
      retry: true,
      returnMeta: true,
      listIfMatch: !opts.bustLiveCache ? prev?.sig : undefined,
    });
    const meta = raw as HttpClientMetaResult;
    if (meta?.unchanged && prev?.rows && !opts.bustLiveCache) return prev.rows;
    const data = meta?.body ?? raw;
    const list = Array.isArray(data) ? data : (data?.content ?? data?.items ?? []);
    const mapped = list
      .filter((row: unknown) => row && typeof row === 'object')
      .map((row: unknown) => mapSegmentRow(segment, row as Record<string, unknown>))
      .filter((j: Job) => {
        const idOk = j.id != null && String(j.id).trim() !== '';
        const nameOk = !!String((j as { name?: string }).name || '').trim();
        return idOk && nameOk && (j as { isMatchHistory?: boolean }).isMatchHistory !== true;
      })
      .filter((j: Job) => {
        if (segment !== 'gujik') return true;
        return (j.type || 'seeker') === 'seeker';
      });
    const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
    setJobsLiveListCacheEntry(cacheKey, { sig, rows: mapped });
    cacheJobsListOffline(cacheKey, mapped);
    return mapped;
  } catch (_error) {
    const cached = readJobsCacheFallback(cacheKey);
    if (cached) return cached;
    return [];
  }
}

export function peekMenuSegmentListForInstantUI(segment: MenuSegmentListKey): Job[] | null {
  const cacheKey = jobsOfflineCacheKey(CACHE_CONTEXT[segment]);
  const live = jobsLiveListByContext.get(cacheKey);
  if (live?.rows?.length) return live.rows;
  return readJobsCacheFallback(cacheKey);
}

export const menuSegmentRepo = {
  getAlbaPostings: (optsOrSignal?: AbortSignal | GetMenuSegmentListOpts) =>
    fetchMenuSegmentList('alba', normalizeOpts(optsOrSignal)),
  getStoreTransferList: (optsOrSignal?: AbortSignal | GetMenuSegmentListOpts) =>
    fetchMenuSegmentList('storeTransfer', normalizeOpts(optsOrSignal)),
};

export function isStoreTransferLeasePageTitle(title: string): boolean {
  const t = String(title || '').trim();
  return (
    t === '부동산' ||
    t === '매장 양도양수' ||
    t === '상점임대' ||
    t === '점포임대' ||
    t === '상가임대'
  );
}

export function isStoreTransferPageTitle(title: string): boolean {
  const t = String(title || '').trim();
  return t === '부동산' || t === '매장 양도양수';
}
