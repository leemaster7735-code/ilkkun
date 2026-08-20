
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { offlineStore } from '../storage/offlineStore';
import { getListPagePersistenceLabel } from '../storage/listPageScope';

export interface ChartDataItem {
  name: string;
  users: number;
  matches: number;
}


export type StatsRange = 'today' | '7d' | '30d' | 'all';

export interface DashboardStats {
  chartData: ChartDataItem[];
  summary: {
    totalUsers: number;
    newUsers: number;
    pendingApproval: number;
    liveMatches: number;
    unmatched: number;
    withdrawn: number;
  };
}

function statsOfflineCacheKey(range: StatsRange): string {
  const page = getListPagePersistenceLabel();
  const seg = page ? encodeURIComponent(page).slice(0, 80) : '_';
  return `stats_${range}_${seg}`;
}

export const statsRealRepo = {
  getDashboardStats: async (range: StatsRange, signal?: AbortSignal): Promise<DashboardStats> => {
    const cacheKey = statsOfflineCacheKey(range);
    try {
      const data = await httpClient(`${ENDPOINTS.STATS.DASHBOARD}?range=${range}`, { method: 'GET', signal });
      offlineStore.set(cacheKey, data);
      return data;
    } catch (error) {
      console.warn('Stats fetch failed, falling back to cache');
      // Access the .value property of the object returned by offlineStore.get
      const cached = offlineStore.get<DashboardStats>(cacheKey).value;
      if (cached) return cached;
      throw error; // 최소한의 기본 데이터도 없으면 에러 전파
    }
  }
};