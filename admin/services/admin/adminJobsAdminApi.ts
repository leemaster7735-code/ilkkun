/**
 * PC 관리자 — 모바일 jobs 원글·매칭 행 수정·삭제
 *
 * Node `mobile/server/index.mjs`:
 *   PATCH  /api/admin/jobs/:id
 *   DELETE /api/admin/jobs/:id
 *
 * 실시간완료 행 id 는 `originId::matchHistoryId` 형태일 수 있음(서버가 원글·MH 각각 삭제).
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetch(path: string, init?: RequestInit): Promise<void> {
  if (!isMemberSignupApiEnabled()) {
    throw new Error('관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.');
  }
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
}

/** 기존 문서 키를 유지하는 얕은 병합 PATCH */
export async function patchAdminJob(
  jobId: string,
  patch: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<void> {
  const id = String(jobId || '').trim();
  if (!id) throw new Error('job id가 비어 있습니다.');
  await adminFetch(`/api/admin/jobs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    signal,
  });
}

/**
 * 실시간완료 행 — `originId::matchHistoryId` 는 한 번의 DELETE 로 서버가 분해·연쇄 처리.
 * (이전: 클라이언트가 `::` 로 쪼개 2회 DELETE → 1차에 MH까지 soft-delete 되면 2차 404)
 */
export async function deleteAdminJob(jobId: string, signal?: AbortSignal): Promise<void> {
  const raw = String(jobId || '').trim();
  if (!raw) throw new Error('job id가 비어 있습니다.');
  await adminFetch(`/api/admin/jobs/${encodeURIComponent(raw)}`, {
    method: 'DELETE',
    signal,
  });
}

/** MockUser / API 행 → 삭제용 route id (복합 키 우선) */
export function resolveAdminJobDeleteRouteId(row: {
  id?: string;
  guinRealtimeCompleteOriginId?: string;
  matchHistoryId?: string;
  matchOriginId?: string;
  isMatchHistory?: boolean;
}): string {
  const oid = String(
    row.guinRealtimeCompleteOriginId || row.matchOriginId || '',
  ).trim();
  const mh = String(
    row.matchHistoryId || (row.isMatchHistory ? row.id : '') || '',
  ).trim();
  if (oid && mh) return `${oid}::${mh}`;
  return String(row.id || '').trim();
}

/**
 * PC 관리자 — 매칭내역(MH) 취소 → 원글 구인중/대기중 복귀
 * POST /api/admin/jobs/:id/match-cancel
 */
export async function cancelAdminJobMatch(
  routeId: string,
  signal?: AbortSignal,
): Promise<void> {
  const raw = String(routeId || '').trim();
  if (!raw) throw new Error('job id가 비어 있습니다.');
  await adminFetch(`/api/admin/jobs/${encodeURIComponent(raw)}/match-cancel`, {
    method: 'POST',
    body: JSON.stringify({}),
    signal,
  });
}
