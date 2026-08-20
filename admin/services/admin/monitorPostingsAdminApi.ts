/**
 * 실시간관제지도 — 모바일 등록 건 통합 조회 (선택)
 *
 * Node `mobile/server` 예시:
 *   GET /api/admin/realtime-monitoring/{recruit|seeker|daily|alba|store-transfer|product-auction|errand}
 *   → { postings?: JobLike[], seekers?: JobLike[], items?: JobLike[] }
 *   (구버전 fallback: GET /api/admin/monitor-postings)
 *
 * 인증·베이스 URL: memberSignupApi / liveMatchingAdminApi 와 동일
 *
 * 심부름·경매 등 **Job 원본 행**은 이 레이어에서 필드를 좁히지 않습니다(배열만 파싱).
 * PC 관리자가 나중에 저장/PATCH 를 붙일 때도 JSON merge 로 unknown 키를 유지하세요(`utils/errandAdmin` 주석 참고).
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/json' };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetchJson(
  path: string,
  signal?: AbortSignal,
  cache: RequestCache = 'default',
): Promise<unknown> {
  const base = getMemberAdminApiBase();
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, { method: 'GET', signal, headers: buildHeaders(), cache });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  return (await res.json()) as unknown;
}

function asObjectArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
}

function parsePayload(json: unknown): { postings: Record<string, unknown>[]; seekers: Record<string, unknown>[] } {
  if (!json || typeof json !== 'object') return { postings: [], seekers: [] };
  const o = json as Record<string, unknown>;
  const nested = o.data;
  const root = nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : o;

  const postings =
    asObjectArray(root.postings).length > 0
      ? asObjectArray(root.postings)
      : asObjectArray(root.employerPostings).length > 0
        ? asObjectArray(root.employerPostings)
        : asObjectArray(root.items).length > 0
          ? asObjectArray(root.items)
          : asObjectArray(root.jobs);

  const seekers =
    asObjectArray(root.seekers).length > 0
      ? asObjectArray(root.seekers)
      : asObjectArray(root.jobSeekers).length > 0
        ? asObjectArray(root.jobSeekers)
        : asObjectArray(root.seekerProfiles);

  return { postings, seekers };
}

const SEGMENTED_PATHS = [
  '/api/admin/realtime-monitoring/recruit',
  '/api/admin/realtime-monitoring/seeker',
  '/api/admin/realtime-monitoring/daily',
  '/api/admin/realtime-monitoring/alba',
  '/api/admin/realtime-monitoring/store-transfer',
  '/api/admin/realtime-monitoring/product-auction',
  '/api/admin/realtime-monitoring/errand',
] as const;

const CANDIDATE_PATHS = ['/api/admin/monitor-postings', '/api/admin/realtime-monitoring/postings'];

/** `GET /api/admin/realtime-monitoring/map-bundle` — 모바일 jobs 좌표 기반 선·스토어 */
export type MonitorMapBundleLine = {
  id: string;
  kind?: string;
  segment?: string;
  from?: { lat?: number; lng?: number };
  to?: { lat?: number; lng?: number };
};

export type MonitorMapBundleStore = Record<string, unknown> & {
  id?: unknown;
  segment?: unknown;
  name?: unknown;
  address?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  category?: unknown;
  status?: unknown;
};

export type MonitorMapBundleMember = Record<string, unknown> & {
  id?: unknown;
  segment?: unknown;
  name?: unknown;
  address?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  category?: unknown;
  status?: unknown;
  /** Node map-bundle: 구인 글 위치 마커는 `employer`, 구직 글은 생략·seeker */
  pinRole?: unknown;
};

export function isMonitorPostingsAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchMonitorMapBundleAdmin(signal?: AbortSignal): Promise<{
  lines: MonitorMapBundleLine[];
  stores: MonitorMapBundleStore[];
  members: MonitorMapBundleMember[];
} | null> {
  if (!isMonitorPostingsAdminApiEnabled()) return null;
  try {
    const json = await adminFetchJson('/api/admin/realtime-monitoring/map-bundle', signal);
    if (!json || typeof json !== 'object') return null;
    const o = json as Record<string, unknown>;
    const lines = Array.isArray(o.lines) ? (o.lines as MonitorMapBundleLine[]) : [];
    const stores = Array.isArray(o.stores) ? (o.stores as MonitorMapBundleStore[]) : [];
    const members = Array.isArray(o.members) ? (o.members as MonitorMapBundleMember[]) : [];
    return { lines, stores, members };
  } catch {
    return null;
  }
}

/** 서버에 엔드포인트가 없으면 빈 배열(조용히 무시). */
export async function fetchMonitorPostingsAdmin(signal?: AbortSignal): Promise<{
  postings: Record<string, unknown>[];
  seekers: Record<string, unknown>[];
}> {
  if (!isMonitorPostingsAdminApiEnabled()) {
    return { postings: [], seekers: [] };
  }
  const mergedPostings: Record<string, unknown>[] = [];
  const mergedSeekers: Record<string, unknown>[] = [];

  for (const path of SEGMENTED_PATHS) {
    try {
      const json = await adminFetchJson(path, signal);
      const parsed = parsePayload(json);
      mergedPostings.push(...parsed.postings);
      mergedSeekers.push(...parsed.seekers);
      continue;
    } catch {
      /* ignore one segmented route error */
    }
  }

  if (mergedPostings.length > 0 || mergedSeekers.length > 0) {
    return { postings: mergedPostings, seekers: mergedSeekers };
  }

  for (const path of CANDIDATE_PATHS) {
    try {
      const json = await adminFetchJson(path, signal);
      return parsePayload(json);
    } catch {
      /* try next path */
    }
  }
  return { postings: [], seekers: [] };
}

/** 상품경매 전용 — `GET /api/admin/realtime-monitoring/product-auction` (모바일 jobs와 동일 원본) */
export async function fetchProductAuctionMonitorAdmin(signal?: AbortSignal): Promise<{
  postings: Record<string, unknown>[];
  seekers: Record<string, unknown>[];
  serverTime: string | null;
}> {
  if (!isMonitorPostingsAdminApiEnabled()) {
    throw new Error('관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.');
  }
  const json = await adminFetchJson('/api/admin/realtime-monitoring/product-auction', signal);
  const parsed = parsePayload(json);
  let serverTime: string | null = null;
  if (json && typeof json === 'object') {
    const st = (json as Record<string, unknown>).serverTime;
    if (typeof st === 'string') serverTime = st;
  }
  return { ...parsed, serverTime };
}

/** 심부름 전용 — `GET /api/admin/realtime-monitoring/errand` (모바일 jobs와 동일 원본) */
export async function fetchErrandMonitorAdmin(signal?: AbortSignal): Promise<{
  postings: Record<string, unknown>[];
  seekers: Record<string, unknown>[];
  serverTime: string | null;
}> {
  if (!isMonitorPostingsAdminApiEnabled()) {
    throw new Error('관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.');
  }
  const json = await adminFetchJson('/api/admin/realtime-monitoring/errand', signal, 'no-store');
  const parsed = parsePayload(json);
  let serverTime: string | null = null;
  if (json && typeof json === 'object') {
    const st = (json as Record<string, unknown>).serverTime;
    if (typeof st === 'string') serverTime = st;
  }
  return { ...parsed, serverTime };
}
