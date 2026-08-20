
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { offlineStore } from '../storage/offlineStore';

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
    /** 금일 누적(상단바 황금 테두리 등) */
    unmatchedToday?: number;
    withdrawnToday?: number;
  };
}

export const statsRealRepo = {
  getDashboardStats: async (range: StatsRange, signal?: AbortSignal): Promise<DashboardStats> => {
    const CACHE_KEY = `stats_${range}`;
    try {
      const data = await httpClient(`${ENDPOINTS.STATS.DASHBOARD}?range=${range}`, { method: 'GET', signal });
      offlineStore.set(CACHE_KEY, data);
      return data;
    } catch (error) {
      console.warn('Stats fetch failed, falling back to cache');
      // Access the .value property of the object returned by offlineStore.get
      const cached = offlineStore.get<DashboardStats>(CACHE_KEY).value;
      if (cached) return cached;
      throw error; // 최소한의 기본 데이터도 없으면 에러 전파
    }
  }
};