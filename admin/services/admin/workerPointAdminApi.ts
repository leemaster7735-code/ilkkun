/**
 * 일꾼정산 — 회원 포인트 충전·차감·원장 (Node registrationApi)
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
  return (await res.json()) as unknown;
}

export type MemberPointProfile = {
  loginId: string;
  profile: {
    profilePhoto: string | null;
    name: string;
    tradeName: string;
    role: string;
    memberNo: string | null;
    phone: string;
    registrationNumberFront: string;
    registrationNumberBack: string;
    rrnDisplay: string;
    bankName: string;
    accountNo: string;
  };
  pointBalanceWon: number;
};

export type PointLedgerEntry = {
  id: string;
  loginId: string;
  direction: 'credit' | 'debit';
  amountWon: number;
  balanceAfter: number;
  createdAt: string;
  depositDate?: string | null;
  bankName?: string | null;
  accountNo?: string | null;
  memo?: string | null;
};

export function isWorkerPointAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchMemberPointProfile(loginId: string, signal?: AbortSignal): Promise<MemberPointProfile> {
  const id = String(loginId || '').trim().toLowerCase();
  const json = (await adminFetchJson(`/api/admin/members/${encodeURIComponent(id)}/point-profile`, {
    method: 'GET',
    signal,
  })) as MemberPointProfile;
  return json;
}

export async function postMemberPointAdjust(
  loginId: string,
  body: {
    direction: 'credit' | 'debit';
    amountWon: number;
    depositDate?: string;
    bankName?: string;
    accountNo?: string;
    memo?: string;
  },
  signal?: AbortSignal,
): Promise<{ ok: boolean; pointBalanceWon: number }> {
  const id = String(loginId || '').trim().toLowerCase();
  return (await adminFetchJson(`/api/admin/members/${encodeURIComponent(id)}/point-adjust`, {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  })) as { ok: boolean; pointBalanceWon: number };
}

export async function fetchMemberPointLedger(
  loginId: string,
  opts?: { from?: string; to?: string; signal?: AbortSignal },
): Promise<PointLedgerEntry[]> {
  const id = String(loginId || '').trim().toLowerCase();
  const q = new URLSearchParams();
  if (opts?.from) q.set('from', opts.from);
  if (opts?.to) q.set('to', opts.to);
  const qs = q.toString();
  const json = (await adminFetchJson(
    `/api/admin/members/${encodeURIComponent(id)}/point-ledger${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal: opts?.signal },
  )) as { entries?: PointLedgerEntry[] };
  return Array.isArray(json.entries) ? json.entries : [];
}
