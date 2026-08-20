import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';

export type AdInquiryItem = {
  id: string;
  bannerId?: string;
  bannerTitle?: string;
  name: string;
  contact: string;
  title: string;
  content: string;
  readByAdmin?: boolean;
  createdAt: string;
};

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const sameOrigin = typeof window !== 'undefined' && window.location?.origin ? String(window.location.origin) : '';
  const bases = sameOrigin && sameOrigin !== base ? [base, sameOrigin] : [base];
  let last: Error | null = null;
  for (const b of bases) {
    try {
      const res = await fetch(`${b}${path}`, {
        ...init,
        cache: 'no-store',
        headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      last = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw last ?? new Error('광고문의 API 요청 실패');
}

export function isAdInquiryAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchAdInquirySummary(signal?: AbortSignal): Promise<{ unread: number; total: number }> {
  if (!isAdInquiryAdminApiEnabled()) return { unread: 0, total: 0 };
  return apiFetch('/api/admin/ad-inquiries/summary', { method: 'GET', signal });
}

export async function fetchAdInquiryItems(signal?: AbortSignal): Promise<AdInquiryItem[]> {
  if (!isAdInquiryAdminApiEnabled()) return [];
  const json = await apiFetch<{ items?: AdInquiryItem[] }>('/api/admin/ad-inquiries', { method: 'GET', signal });
  return Array.isArray(json.items) ? json.items : [];
}

export async function markAdInquiryRead(id: string, signal?: AbortSignal): Promise<void> {
  await apiFetch(`/api/admin/ad-inquiries/${encodeURIComponent(id)}/read`, { method: 'POST', signal });
}

