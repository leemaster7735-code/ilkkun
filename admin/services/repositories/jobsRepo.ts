import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { offlineStore } from '../storage/offlineStore';
import {
  applyPublicJobsOutputPipeline,
  jobForPublicApiResponse,
} from '@ilkkun/errand-rules';
import {
  fetchAdminJobsSplit,
  fetchAlbaList,
  fetchAuctionList,
  fetchDailyWageList,
  fetchErrandList,
  fetchGuinPostings,
  fetchGuinSeekers,
  fetchMatchHistoryList,
  fetchStoreTransferList,
} from './adminMenuJobsApi';

/**
 * 관리자 앱이 쓰는 최소 Job 필드(목록 캐시용). API 응답에는 모바일 전용 키가 훨씬 더 붙을 수 있음 — **저장 시 좁힌 스키마로 재직렬화하지 말 것**.
 */
export interface Job {
  id: string | number;
  category: string;
  name: string;
  address: string;
  payType: string;
  payAmount: string;
  image: string;
  status?: string;
  type?: string;
  [key: string]: unknown;
}

function cacheKeyFor(context: string): string {
  return `jobs_list_${context}`;
}

function normalizeListContext(
  contextOrSignal?: string | AbortSignal,
  maybeSignal?: AbortSignal,
): { context: string; signal?: AbortSignal } {
  if (typeof contextOrSignal === 'string') {
    return { context: contextOrSignal.trim() || '구인', signal: maybeSignal };
  }
  return { context: '구인', signal: contextOrSignal };
}

export const jobsRealRepo = {
  /**
   * @param context `구인` | `구직` | `상품경매` | `심부름` | `아르바이트` | `부동산` 등 — 분리 API로 조회
   */
  getJobsList: async (
    contextOrSignal?: string | AbortSignal,
    maybeSignal?: AbortSignal,
  ): Promise<Job[]> => {
    const { context, signal } = normalizeListContext(contextOrSignal, maybeSignal);
    const cacheKey = cacheKeyFor(context);
    try {
      let rows: Job[];
      if (context === '구직') {
        rows = await fetchGuinSeekers(signal);
      } else if (context === '상품판매' || context === '상품경매' || context === '폐업제품') {
        rows = await fetchAuctionList(signal);
      } else if (context === '심부름' || context.includes('심부')) {
        rows = await fetchErrandList(signal);
      } else if (context === '아르바이트') {
        rows = await fetchAlbaList(signal);
      } else if (
        context === '부동산' ||
        context === '매장 양도양수' ||
        context === '점포임대' ||
        context === '상점임대' ||
        context === '상가임대'
      ) {
        rows = await fetchStoreTransferList(signal);
      } else if (context === '일당') {
        rows = await fetchDailyWageList(signal);
      } else if (context.includes('매칭')) {
        rows = await fetchMatchHistoryList(signal);
      } else {
        rows = await fetchGuinPostings(signal);
      }
      offlineStore.set(cacheKey, rows);
      return rows;
    } catch (_error) {
      console.warn('Jobs fetch failed, falling back to cache');
      const cached = offlineStore.get<Job[]>(cacheKey).value || [];
      return applyPublicJobsOutputPipeline(cached) as Job[];
    }
  },
  /** 구인+구직 병합(레거시 `GET /jobs` 대체) */
  getJobsListMerged: async (signal?: AbortSignal): Promise<Job[]> => {
    const { postings, seekers } = await fetchAdminJobsSplit(signal);
    return [...postings, ...seekers];
  },
  getJobDetail: async (id: string): Promise<Job> => {
    const raw = await httpClient(ENDPOINTS.JOBS.DETAIL(id), { method: 'GET' });
    return jobForPublicApiResponse(raw) as Job;
  },
  createJob: async (data: Partial<Job>): Promise<Job> => {
    /**
     * 메뉴 분리 — category 기반으로 올바른 엔드포인트 선택
     * 모바일과 동일하게 메뉴별 라우트 사용
     */
    const page = String(data?.page || data?.matchSourcePage || '').trim();
    const category = String(data?.category || '').trim();
    const employmentType = String(data?.employmentType || '').trim();
    let endpoint = ENDPOINTS.JOBS.CREATE; // 폴백

    if (category === '폐업제품' || category === '상품판매' || category === '상품경매') {
      endpoint = ENDPOINTS.AUCTION.CREATE;
    } else if (category.includes('심부')) {
      endpoint = ENDPOINTS.ERRAND.CREATE;
    } else if (category === '아르바이트') {
      endpoint = ENDPOINTS.ALBA.CREATE;
    } else if (
      category === '부동산' ||
      category === '매장 양도양수' ||
      category === '점포임대' ||
      category === '상점임대' ||
      category === '상가임대'
    ) {
      endpoint = ENDPOINTS.STORE_TRANSFER.CREATE;
    } else if (category === '구직') {
      endpoint = ENDPOINTS.GUIN.CREATE;
      (data as Record<string, unknown>).type = 'seeker';
    } else if (category === '일당' || page === '일당' || employmentType === '일당') {
      endpoint = ENDPOINTS.DAILY_WAGE.CREATE;
      if (!data.page && !data.matchSourcePage) {
        (data as Record<string, unknown>).page = '일당';
        (data as Record<string, unknown>).matchSourcePage = '일당';
      }
    } else if (category === '구인') {
      endpoint = ENDPOINTS.GUIN.CREATE;
    }

    const raw = await httpClient(endpoint, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return jobForPublicApiResponse(raw) as Job;
  },
  fetchAuctionList,
  fetchDailyWageList,
  fetchErrandList,
  fetchMatchHistoryList,
  fetchAdminJobsSplit,
};
