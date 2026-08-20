/**
 * 일꾼정산 — 리뷰 건별 수정·삭제 (Node registrationApi)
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

async function adminFetchJson(path: string, init?: RequestInit): Promise<unknown> {
  const base = getMemberAdminApiBase();
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  if (res.status === 204) return null;
  return (await res.json()) as unknown;
}

export type AdminMemberReviewRow = {
  id: string;
  subjectLoginId: string;
  subjectRole: 'Worker' | 'Employer' | string;
  subjectName: string;
  subjectMemberNo: string | null;
  authorLoginId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  /** 리뷰 대상 회원 현재 평균 평점 (리뷰 건수 기준 재계산) */
  subjectCurrentRating: number | null;
  /** 완료 메뉴 (구인·구직·일당 등) */
  sourceMenu?: string;
};

export type AdminMemberReviewListResponse = {
  items: AdminMemberReviewRow[];
  total: number;
  offset: number;
  limit: number;
};

export function isMemberReviewAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchAdminMemberReviews(
  opts?: {
    from?: string;
    to?: string;
    q?: string;
    memberType?: 'all' | 'Worker' | 'Employer';
    offset?: number;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<AdminMemberReviewListResponse> {
  const params = new URLSearchParams();
  if (opts?.from) params.set('from', opts.from);
  if (opts?.to) params.set('to', opts.to);
  if (opts?.q) params.set('q', opts.q);
  if (opts?.memberType && opts.memberType !== 'all') params.set('memberType', opts.memberType);
  if (opts?.offset != null) params.set('offset', String(opts.offset));
  if (opts?.limit != null) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const json = (await adminFetchJson(`/api/admin/member-reviews${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal: opts?.signal,
  })) as AdminMemberReviewListResponse;
  return json;
}

export async function patchAdminMemberReview(
  reviewId: string,
  body: { rating?: number; comment?: string },
): Promise<{ ok: boolean; item: AdminMemberReviewRow }> {
  const id = String(reviewId || '').trim();
  return (await adminFetchJson(`/api/admin/member-reviews/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })) as { ok: boolean; item: AdminMemberReviewRow };
}

export async function deleteAdminMemberReview(reviewId: string): Promise<{ ok: boolean }> {
  const id = String(reviewId || '').trim();
  return (await adminFetchJson(`/api/admin/member-reviews/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })) as { ok: boolean };
}
