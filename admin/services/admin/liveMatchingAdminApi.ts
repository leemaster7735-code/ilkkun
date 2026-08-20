/**
 * 실시간매칭 — PC 관리자 (구인·구직·일당·아르바이트)
 *
 * Node `mobile/server/index.mjs`:
 *   GET /api/admin/live-matching — 원글 + `isMatchHistory` 매칭내역(구인·4메뉴, 30분 창)
 *
 * 인증: memberSignupApi 와 동일 Bearer
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  return (await res.json()) as T;
}

export type LiveMatchingAdminRow = {
  /** 실시간완료: `originId::matchHistoryId` 복합 키 — DELETE/PATCH 시 서버가 분해 처리 */
  id: string;
  guinRealtimeCompleteOriginId?: string;
  matchHistoryId?: string;
  name: string;
  role: 'Worker' | 'Employer';
  category: string;
  loc: string;
  date: string;
  status: string;
  image: string;
  employmentType?: string;
  matchWindowExpiresAt?: string | null;
  /** 매칭내역(MH) 행 — 모바일 handshake·30분 확인과 동기 */
  isMatchHistory?: boolean;
  matchOriginId?: string;
  authorAccountType?: string;
  jobType?: string;
  rating?: number;
  authorLoginId?: string;
  applicantLoginId?: string;
  target?: {
    id: string;
    name: string;
    role: string;
    loc: string;
    category: string;
    status: string;
    image: string;
    rating?: number;
  };
};

export type LiveMatchingAdminPayload = {
  personal: LiveMatchingAdminRow[];
  corporate: LiveMatchingAdminRow[];
  /** GET /api/admin/live-matching — 모바일·실시간매칭 목록과 동일 SSOT 집계 */
  matchingByType?: Record<'구인' | '구직' | '일당' | '아르바이트', number>;
  serverTime?: string;
};

export function isLiveMatchingAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchLiveMatchingAdmin(signal?: AbortSignal): Promise<LiveMatchingAdminPayload> {
  if (!isLiveMatchingAdminApiEnabled()) {
    return { personal: [], corporate: [], serverTime: undefined };
  }
  return adminFetch<LiveMatchingAdminPayload>('/api/admin/live-matching', { method: 'GET', signal });
}

export type AdminRecruitOriginDetail = {
  origin: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
};

function resolveRecruitMenuApiPrefix(menu?: string): string | null {
  const m = String(menu || '').trim();
  if (m === '구인' || m.endsWith('구인')) return '/guin';
  if (m === '구직' || m.endsWith('구직')) return '/gujik';
  if (m === '일당' || m.includes('일당')) return '/daily';
  if (m === '아르바이트' || m.includes('아르바이트') || m.includes('알바')) return '/alba';
  return null;
}

export type FetchAdminRecruitOriginOpts = {
  /** 구인·구직·일당·아르바이트 — admin 실패 시 `/api/{menu}/:id` 폴백 */
  menu?: string;
  /** 메뉴 단건 API용 원글 id (`originId::mh` 복합 키와 구분) */
  originId?: string;
  signal?: AbortSignal;
};

/** PC 관리자 매칭상세 — 구인·구직·일당·아르바이트 원글 전체 body */
export async function fetchAdminRecruitOriginDetail(
  jobId: string,
  opts?: FetchAdminRecruitOriginOpts,
): Promise<AdminRecruitOriginDetail | null> {
  if (!isLiveMatchingAdminApiEnabled()) return null;
  const routeId = String(jobId || '').trim();
  const originId = String(opts?.originId || routeId).trim();
  const signal = opts?.signal;
  if (!routeId && !originId) return null;

  if (routeId) {
    try {
      const json = await adminFetch<{
        origin?: Record<string, unknown>;
        matchHistory?: Record<string, unknown>;
      }>(`/api/admin/jobs/${encodeURIComponent(routeId)}`, { method: 'GET', signal });
      if (json.origin && typeof json.origin === 'object') {
        return {
          origin: json.origin,
          matchHistory:
            json.matchHistory && typeof json.matchHistory === 'object' ? json.matchHistory : undefined,
        };
      }
    } catch {
      /* 메뉴 단건 API 폴백 */
    }
  }

  const prefix = resolveRecruitMenuApiPrefix(opts?.menu);
  if (prefix && originId) {
    try {
      const raw = await adminFetch<Record<string, unknown>>(`/api${prefix}/${encodeURIComponent(originId)}`, {
        method: 'GET',
        signal,
      });
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return { origin: raw };
      }
    } catch {
      /* both failed */
    }
  }

  return null;
}
