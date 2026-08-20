/**
 * 메뉴별 매칭내역 목록 GET — 경로·캐시 키만 주입 (httpClient 공용).
 */
import { httpClient, type HttpClientMetaResult } from '../api/httpClient';
import { hasStoredMemberSessionToken } from '../api/authToken';
import { jobsPollSignature } from '../jobs/jobsPollSignature';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { MOBILE_LIST_FETCH_TIMEOUT_MS } from '../../constants/mobileTiming';
import { offlineStore } from '../storage/offlineStore';
import { type Job } from '../repositories/commonJobUtils';
import {
  cacheJobsListOffline,
  jobsLiveListByContext,
  mhMemKey,
  mhOfflineKey,
  readJobsCacheFallback,
  setJobsLiveListCacheEntry,
} from '../repositories/jobsListCache';

export type MenuMatchListHttp = {
  getJobsFullListForMatchHistory: (
    signal?: AbortSignal,
    opts?: { bustLiveCache?: boolean },
  ) => Promise<Job[]>;
};

export function createMenuMatchListHttp(opts: {
  listPath: string;
  menuScope: string;
  mapRow: (raw: Record<string, unknown>) => Job;
}): MenuMatchListHttp {
  const listPath = String(opts.listPath || '').trim();
  const menuScope = String(opts.menuScope || '').trim() || 'shared';
  const mapRow = opts.mapRow;
  const memKey = mhMemKey(menuScope);
  const cacheKey = mhOfflineKey(menuScope);

  return {
    async getJobsFullListForMatchHistory(signal, fetchOpts) {
      if (!hasStoredMemberSessionToken()) return [];
      if (fetchOpts?.bustLiveCache) {
        jobsLiveListByContext.delete(memKey);
        try {
          offlineStore.remove(cacheKey);
        } catch {
          /* ignore */
        }
      }
      const prev = jobsLiveListByContext.get(memKey);
      const qs: string[] = [`_=${Date.now()}`];
      if (prev?.sig && !fetchOpts?.bustLiveCache) {
        qs.unshift(`ifSig=${encodeURIComponent(prev.sig)}`);
      }
      const url = `${listPath}?${qs.join('&')}`;
      try {
        const raw = await httpClient(url, {
          method: 'GET',
          signal,
          timeout: MOBILE_LIST_FETCH_TIMEOUT_MS,
          retry: true,
          returnMeta: true,
          listIfMatch: !fetchOpts?.bustLiveCache ? prev?.sig : undefined,
        });
        const meta = raw as HttpClientMetaResult;
        if (meta?.unchanged && prev?.rows) return prev.rows;
        const data = meta?.body ?? raw;
        const list = Array.isArray(data) ? data : (data?.content ?? data?.items ?? []);
        const mapped = list
          .filter((row: unknown) => row && typeof row === 'object')
          .map((row: unknown) => mapRow(jobForPublicApiResponse(row as Record<string, unknown>)))
          .filter((j: Job) => j.id != null && String(j.id).trim() !== '');
        const sig = String(meta?.listSig || '').trim() || jobsPollSignature(mapped);
        setJobsLiveListCacheEntry(memKey, { sig, rows: mapped });
        cacheJobsListOffline(cacheKey, mapped);
        return mapped;
      } catch (error) {
        const status = (error as { status?: number })?.status;
        const code = (error as { code?: string })?.code;
        if (status === 401 || code === 'AUTH_TOKEN_MISSING') return [];
        const cached = readJobsCacheFallback(cacheKey);
        if (cached) return cached;
        return [];
      }
    },
  };
}
