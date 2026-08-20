import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';

export interface MatchRequest {
  id: string;
  jobId: string;
  requesterId: string;
  status: 'PENDING' | 'CONFIRMED';
  createdAt?: string;
  expiresAt?: string;
}

export const matchesRealRepo = {
  requestMatch: async (jobId: string, requesterId: string): Promise<MatchRequest> => {
    const url = `${ENDPOINTS.MATCHES.REQUEST}?jobId=${encodeURIComponent(jobId)}&requesterId=${encodeURIComponent(requesterId)}`;
    return httpClient(url, { method: 'POST' }) as Promise<MatchRequest>;
  },
  confirmMatch: async (matchId: string, confirmerId: string): Promise<MatchRequest> => {
    const url = `${ENDPOINTS.MATCHES.CONFIRM}?matchId=${encodeURIComponent(matchId)}&confirmerId=${encodeURIComponent(confirmerId)}`;
    return httpClient(url, { method: 'POST' }) as Promise<MatchRequest>;
  },
  getLiveMatches: async () => ({ seekers: [], employers: [] }),
  getCompletedMatches: async () => [],
};
