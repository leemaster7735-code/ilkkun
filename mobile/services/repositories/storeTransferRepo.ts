import { httpClient } from '../api/httpClient';
import { storeTransferCrudPaths } from '../api/jobsListRouting';
import { HTTP_JOB_WRITE_TIMEOUT_MS } from '../../constants/mobileTiming';
import { type Job } from './commonJobUtils';
import { mapBackendToFrontend } from '../storeTransfer/storeTransferJobMapper';
import { mapFrontendToBackend } from '../storeTransfer/storeTransferWriteMapper';
import { jobForPublicApiResponse } from '@ilkkun/errand-rules';
import { notifyStoreTransferListRefresh } from '../storeTransfer/storeTransferListRefresh';
import { prependJobToLiveListCache } from './jobsListCache';
import {
  fetchMenuSegmentList,
  type GetMenuSegmentListOpts,
} from './menuSegmentRepo';

function normalizeOpts(opts?: GetMenuSegmentListOpts | AbortSignal): GetMenuSegmentListOpts {
  if (!opts) return {};
  if (typeof AbortSignal !== 'undefined' && opts instanceof AbortSignal) return { signal: opts };
  return opts as GetMenuSegmentListOpts;
}

export const storeTransferRealRepo = {
  getStoreTransferList: (opts?: GetMenuSegmentListOpts | AbortSignal) =>
    fetchMenuSegmentList('storeTransfer', normalizeOpts(opts)),
  
  getStoreTransferDetail: async (id: string): Promise<Job> => {
    const raw = await httpClient(storeTransferCrudPaths().detail(String(id)));
    return mapBackendToFrontend(jobForPublicApiResponse(raw));
  },

  createStoreTransferListing: async (data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend(data as Record<string, unknown>);
    const t0 = Date.now();
    console.log('[storeTransferRepo] createStoreTransferListing start', { id: body?.id });
    try {
      const raw = await httpClient(storeTransferCrudPaths().create, {
        method: 'POST',
        body: JSON.stringify(body),
        timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
      });
      const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
      console.log('[storeTransferRepo] createStoreTransferListing ok', { id: mapped?.id, ms: Date.now() - t0 });
      try {
        prependJobToLiveListCache('부동산', mapped);
        notifyStoreTransferListRefresh('부동산', { immediate: true, bustLiveCache: true });
      } catch {
        /* ignore cache merge */
      }
      return mapped;
    } catch (e) {
      console.error('[storeTransferRepo] createStoreTransferListing failed', e, { ms: Date.now() - t0 });
      throw e;
    }
  },

  patchStoreTransferListing: async (id: string, data: Partial<Job>): Promise<Job> => {
    const body = mapFrontendToBackend(data as Record<string, unknown>);
    const raw = await httpClient(storeTransferCrudPaths().patch(String(id)), {
      method: 'PATCH',
      body: JSON.stringify(body),
      timeout: HTTP_JOB_WRITE_TIMEOUT_MS,
    });
    const mapped = mapBackendToFrontend(jobForPublicApiResponse(raw));
    notifyStoreTransferListRefresh('부동산', { immediate: true, bustLiveCache: true });
    return mapped;
  },

  deleteStoreTransferListing: async (id: string): Promise<void> => {
    const sid = String(id || '').trim();
    if (!sid) throw new Error('부동산 ID 가 필요합니다.');
    await httpClient(storeTransferCrudPaths().delete(sid), { method: 'DELETE' });
    notifyStoreTransferListRefresh('부동산', { immediate: true, bustLiveCache: true });
  },
};
