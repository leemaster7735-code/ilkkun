/**
 * PC 관리자 — 8대 메뉴 분리 API
 * (`/guin`, `/auction`, `/errand`, `/alba`, `/store-transfer`, `/jobs/matches`)
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import {
  applyPublicJobsOutputPipeline,
  jobForPublicApiResponse,
} from '@ilkkun/errand-rules';
import type { Job } from './jobsRepo';

function parseListPayload(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const o = data as { content?: unknown[]; items?: unknown[] };
    if (Array.isArray(o.content)) return o.content;
    if (Array.isArray(o.items)) return o.items;
  }
  return [];
}

function mapRows(list: unknown[]): Job[] {
  return applyPublicJobsOutputPipeline(
    list.map((row) => jobForPublicApiResponse(row as Record<string, unknown>)),
  ) as Job[];
}

export async function fetchGuinPostings(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.GUIN.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchGuinSeekers(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.GUIN.LIST_SEEKERS, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchAuctionList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.AUCTION.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchErrandList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.ERRAND.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchAlbaList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.ALBA.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchDailyWageList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.DAILY_WAGE.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchStoreTransferList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.STORE_TRANSFER.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

export async function fetchMatchHistoryList(signal?: AbortSignal): Promise<Job[]> {
  const data = await httpClient(ENDPOINTS.MATCH_JOBS.LIST, { method: 'GET', signal });
  return mapRows(parseListPayload(data));
}

/**
 * 관리자 상단 카운트·관제 폴백용.
 * 한쪽 엔드포인트가 404/오류여도 대시보드 전체가 깨지지 않도록 개별 방어한다.
 */
export async function fetchAdminJobsSplit(signal?: AbortSignal): Promise<{
  postings: Job[];
  seekers: Job[];
}> {
  const [postingsRes, seekersRes] = await Promise.allSettled([
    fetchGuinPostings(signal),
    fetchGuinSeekers(signal),
  ]);
  const postings = postingsRes.status === 'fulfilled' ? postingsRes.value : [];
  const seekers = seekersRes.status === 'fulfilled' ? seekersRes.value : [];
  if (postingsRes.status === 'rejected') {
    console.warn('[adminJobsSplit] postings 조회 실패', postingsRes.reason);
  }
  if (seekersRes.status === 'rejected') {
    console.warn('[adminJobsSplit] seekers 조회 실패', seekersRes.reason);
  }
  return { postings, seekers };
}
