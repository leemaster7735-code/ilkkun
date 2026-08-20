/**
 * 구인 실시간완료(원글 이관) — PC 관리자
 *
 * Node `mobile/server/index.mjs`:
 *   GET /api/admin/jobs/realtime-complete?matchSourcePage=구인
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';
import type { LiveMatchingAdminRow } from './liveMatchingAdminApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/json' };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  const configured = getMemberAdminApiBase();
  const bases = [configured];
  if (typeof window !== 'undefined' && window.location?.origin) {
    const sameOrigin = String(window.location.origin).trim().replace(/\/$/, '');
    if (sameOrigin && !bases.includes(sameOrigin)) bases.push(sameOrigin);
  }
  let lastErr: Error | null = null;
  for (const base of bases) {
    const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal,
        headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
      }
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr ?? new Error('guin realtime-complete admin API 요청 실패');
}

export type GuinRealtimeCompletePayload = {
  postings: LiveMatchingAdminRow[];
  matchSourcePage?: string;
  serverTime?: string;
};

export function isGuinRealtimeCompleteAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchGuinRealtimeCompleteAdmin(
  signal?: AbortSignal,
  matchSourcePage = '구인',
): Promise<GuinRealtimeCompletePayload> {
  if (!isGuinRealtimeCompleteAdminApiEnabled()) {
    return { postings: [], matchSourcePage, serverTime: undefined };
  }
  const q = encodeURIComponent(matchSourcePage);
  return adminFetch<GuinRealtimeCompletePayload>(
    `/api/admin/jobs/realtime-complete?matchSourcePage=${q}`,
    signal,
  );
}
