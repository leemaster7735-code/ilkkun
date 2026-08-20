import { ENDPOINTS } from '../api/endpoints';
import { fetchPublicApiJson } from '../api/publicApiFetch';

export type SignupRegionStatItem = {
  region: string;
  workerCount: number;
  employerCount: number;
  total: number;
};

export type SignupRegionStatsResponse = {
  items: SignupRegionStatItem[];
  totals: { workers: number; employers: number; members: number };
  generatedAt: string;
};

export async function fetchSignupRegionStats(signal?: AbortSignal): Promise<SignupRegionStatsResponse | null> {
  return fetchPublicApiJson<SignupRegionStatsResponse>(ENDPOINTS.STATS.SIGNUPS_BY_REGION, { signal });
}
