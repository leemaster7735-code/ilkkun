/**
 * 일꾼정산 — 평점관리 (Node registrationApi)
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import {
  fetchMemberDirectoryFromRegistrationApi,
  getMemberAdminApiBase,
  isMemberSignupApiEnabled,
  mapRemoteSignupToUserRegistration,
} from './memberSignupApi';
import type { AdminMemberReviewRow } from './memberReviewAdminApi';
import {
  deleteAdminMemberReview,
  fetchAdminMemberReviews,
  patchAdminMemberReview,
} from './memberReviewAdminApi';
import type { UserRegistrationData } from '../../types';

export type { AdminMemberReviewRow };

const REVIEW_MENU_LABELS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '부동산',
  '상점경매',
  '심부름',
] as const;

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

function localYmdFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayYmdLocal(): string {
  return localYmdFromIso(new Date().toISOString());
}

function clampRating(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 5;
  return Math.min(5, Math.max(1, n));
}

function avgRatings(reviews: { rating?: number }[]): number | null {
  if (!reviews.length) return null;
  const avg = reviews.reduce((s, r) => s + clampRating(r.rating), 0) / reviews.length;
  return Math.round(avg * 10) / 10;
}

function normalizeSourceMenu(row: Record<string, unknown>): string {
  const alias: Record<string, string> = {
    guin: '구인',
    gujik: '구직',
    daily: '일당',
    alba: '아르바이트',
    store: '부동산',
    auction: '상점경매',
    errand: '심부름',
  };
  const keys = ['sourceMenu', 'matchSourcePage', 'page', 'listingMenu', 'menu', 'completedMenu', 'category', 'type'];
  for (const k of keys) {
    const c = String(row[k] ?? '').trim();
    if (!c) continue;
    if ((REVIEW_MENU_LABELS as readonly string[]).includes(c)) return c;
    if (alias[c]) return alias[c];
  }
  for (const k of keys) {
    const c = String(row[k] ?? '').trim();
    if (c) return c;
  }
  return '—';
}

function profileAvg(user: UserRegistrationData): number | null {
  const raw = user.averageRating;
  if (raw == null || !Number.isFinite(Number(raw))) return null;
  return Math.round(Number(raw) * 10) / 10;
}

function computeTriple(
  subjectReviews: AdminMemberReviewRow[],
  dateYmd: string,
  profileRating: number | null,
) {
  const prior = subjectReviews.filter((r) => localYmdFromIso(r.createdAt) < dateYmd);
  const today = subjectReviews.filter((r) => localYmdFromIso(r.createdAt) === dateYmd);
  const priorCount = prior.length;
  const todayCount = today.length;

  let currentRating = avgRatings(prior);
  if (currentRating == null && priorCount === 0 && todayCount === 0) {
    currentRating = profileRating;
  }

  const todayRating = todayCount > 0 ? avgRatings(today) : null;

  let finalRating: number | null = null;
  if (priorCount > 0 && todayCount > 0 && currentRating != null && todayRating != null) {
    finalRating =
      Math.round(((currentRating * priorCount) + (todayRating * todayCount)) / (priorCount + todayCount) * 10) /
      10;
  } else if (todayCount > 0 && todayRating != null) {
    finalRating = todayRating;
  } else if (currentRating != null) {
    finalRating = currentRating;
  } else {
    finalRating = profileRating;
  }

  const menusToday = [...new Set(today.map((r) => r.sourceMenu || normalizeSourceMenu(r as unknown as Record<string, unknown>)).filter((m) => m && m !== '—'))];
  const menusAll = [...new Set(subjectReviews.map((r) => r.sourceMenu || normalizeSourceMenu(r as unknown as Record<string, unknown>)).filter((m) => m && m !== '—'))];
  const sourceMenus = menusToday.length ? menusToday : menusAll;
  const sourceMenuLabel = sourceMenus.length ? sourceMenus.join(', ') : '—';

  return {
    currentRating,
    todayRating,
    finalRating,
    appliedRating: finalRating,
    todayReviewCount: todayCount,
    totalReviewCount: subjectReviews.length,
    sourceMenuLabel,
    sourceMenus,
  };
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

export type AdminMemberRatingSummaryRow = {
  rowNo?: number;
  loginId: string;
  memberNo: string | null;
  role: 'Worker' | 'Employer' | string;
  displayName: string;
  name: string;
  tradeName: string | null;
  currentRating: number | null;
  todayRating: number | null;
  finalRating: number | null;
  /** @deprecated use finalRating */
  appliedRating?: number | null;
  sourceMenuLabel: string;
  sourceMenus?: string[];
  todayReviewCount: number;
  totalReviewCount: number;
};

export type AdminMemberRatingSummaryResponse = {
  items: AdminMemberRatingSummaryRow[];
  total: number;
  offset: number;
  limit: number;
  date: string;
  todayOnly: boolean;
};

export type AdminMemberRatingReviewGroup = {
  date: string;
  items: AdminMemberReviewRow[];
};

export type AdminMemberRatingDetailResponse = {
  member: Record<string, unknown>;
  summary: AdminMemberRatingSummaryRow;
  reviewGroups: AdminMemberRatingReviewGroup[];
  receivedReviews: AdminMemberReviewRow[];
  date: string;
};

function normalizeSummaryRow(raw: Record<string, unknown>): AdminMemberRatingSummaryRow {
  const finalRating =
    raw.finalRating != null
      ? (Number(raw.finalRating) as number)
      : raw.appliedRating != null
        ? (Number(raw.appliedRating) as number)
        : null;
  return {
    ...(raw as unknown as AdminMemberRatingSummaryRow),
    finalRating,
    appliedRating: finalRating,
    sourceMenuLabel: String(raw.sourceMenuLabel || '—'),
  };
}

function normalizeSummaryResponse(json: AdminMemberRatingSummaryResponse): AdminMemberRatingSummaryResponse {
  return {
    ...json,
    items: (json.items ?? []).map((row) => normalizeSummaryRow(row as unknown as Record<string, unknown>)),
  };
}

async function buildRatingSummaryFallback(
  opts?: {
    date?: string;
    q?: string;
    memberType?: 'all' | 'Worker' | 'Employer';
    todayOnly?: boolean;
    offset?: number;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<AdminMemberRatingSummaryResponse> {
  const dateYmd = opts?.date?.trim() || todayYmdLocal();
  const todayOnly = opts?.todayOnly === true;
  const offset = Math.max(opts?.offset ?? 0, 0);
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 500);
  const q = (opts?.q || '').trim().toLowerCase();
  const memberType = opts?.memberType || 'all';

  const dir = await fetchMemberDirectoryFromRegistrationApi(opts?.signal);
  if (!dir) throw new Error('member-directory unavailable');

  let reviews: AdminMemberReviewRow[] = [];
  try {
    const res = await fetchAdminMemberReviews({ limit: 500, signal: opts?.signal });
    reviews = res.items ?? [];
  } catch {
    reviews = [];
  }

  const todaySubjectSet = new Set(
    reviews
      .filter((r) => localYmdFromIso(r.createdAt) === dateYmd)
      .map((r) => String(r.subjectLoginId || '').trim().toLowerCase())
      .filter(Boolean),
  );

  let members = dir.approved ?? [];
  if (memberType === 'Worker') members = members.filter((m) => m.role === 'Worker');
  if (memberType === 'Employer') members = members.filter((m) => m.role === 'Employer');

  if (todayOnly) {
    members = members.filter((m) => todaySubjectSet.has(String(m.id || '').trim().toLowerCase()));
  }

  let rows: AdminMemberRatingSummaryRow[] = members.map((user) => {
    const loginId = String(user.id || '').trim();
    const subjectReviews = reviews.filter(
      (r) => String(r.subjectLoginId || '').trim().toLowerCase() === loginId.toLowerCase(),
    );
    const isEmployer = user.role === 'Employer';
    const displayName = isEmployer
      ? String(user.tradeName || user.name || loginId).trim()
      : String(user.name || loginId).trim();
    const triple = computeTriple(subjectReviews, dateYmd, profileAvg(user));
    return {
      loginId,
      memberNo: user.memberNo?.trim() || null,
      role: user.role,
      displayName,
      name: isEmployer ? String(user.name || displayName).trim() : displayName,
      tradeName: isEmployer ? displayName : user.tradeName?.trim() || null,
      ...triple,
    };
  });

  if (q) {
    rows = rows.filter((r) => {
      const blob = [r.loginId, r.memberNo, r.displayName, r.name, r.tradeName, r.sourceMenuLabel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }

  rows.sort((a, b) => String(a.memberNo || a.loginId).localeCompare(String(b.memberNo || b.loginId), 'ko'));
  const total = rows.length;
  const slice = rows.slice(offset, offset + limit).map((row, i) => ({ ...row, rowNo: offset + i + 1 }));

  return { items: slice, total, offset, limit, date: dateYmd, todayOnly };
}

export function isMemberRatingAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

export async function fetchAdminMemberRatingSummary(
  opts?: {
    date?: string;
    q?: string;
    memberType?: 'all' | 'Worker' | 'Employer';
    todayOnly?: boolean;
    offset?: number;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<AdminMemberRatingSummaryResponse> {
  const params = new URLSearchParams();
  if (opts?.date) params.set('date', opts.date);
  if (opts?.q) params.set('q', opts.q);
  if (opts?.memberType && opts.memberType !== 'all') params.set('memberType', opts.memberType);
  if (opts?.todayOnly === true) params.set('todayOnly', '1');
  else params.set('todayOnly', '0');
  if (opts?.offset != null) params.set('offset', String(opts.offset));
  if (opts?.limit != null) params.set('limit', String(opts.limit));
  const qs = params.toString();

  try {
    const json = (await adminFetchJson(`/api/admin/member-ratings${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      signal: opts?.signal,
    })) as AdminMemberRatingSummaryResponse;
    return normalizeSummaryResponse(json);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes('404') && !msg.includes('405')) throw e;
    return buildRatingSummaryFallback(opts);
  }
}

export async function fetchAdminMemberRatingDetail(
  loginId: string,
  opts?: { date?: string; signal?: AbortSignal },
): Promise<AdminMemberRatingDetailResponse> {
  const id = String(loginId || '').trim();
  const params = new URLSearchParams();
  if (opts?.date) params.set('date', opts.date);
  const qs = params.toString();

  try {
    const json = (await adminFetchJson(
      `/api/admin/member-ratings/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal: opts?.signal },
    )) as AdminMemberRatingDetailResponse;
    return {
      ...json,
      summary: normalizeSummaryRow(json.summary as unknown as Record<string, unknown>),
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes('404') && !msg.includes('405')) throw e;

    const dateYmd = opts?.date?.trim() || todayYmdLocal();
    const dir = await fetchMemberDirectoryFromRegistrationApi(opts?.signal);
    const user = dir?.approved?.find((u) => String(u.id || '').trim().toLowerCase() === id.toLowerCase());
    if (!user) throw new Error('회원을 찾을 수 없습니다.');

    let reviews: AdminMemberReviewRow[] = [];
    try {
      const res = await fetchAdminMemberReviews({ limit: 500, signal: opts?.signal });
      reviews = res.items ?? [];
    } catch {
      reviews = [];
    }

    const subjectReviews = reviews.filter(
      (r) => String(r.subjectLoginId || '').trim().toLowerCase() === id.toLowerCase(),
    );
    const authored = reviews
      .filter((r) => String(r.authorLoginId || '').trim().toLowerCase() === id.toLowerCase())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const isEmployer = user.role === 'Employer';
    const displayName = isEmployer
      ? String(user.tradeName || user.name || id).trim()
      : String(user.name || id).trim();
    const triple = computeTriple(subjectReviews, dateYmd, profileAvg(user));

    const groupMap = new Map<string, AdminMemberReviewRow[]>();
    for (const row of authored) {
      const d = localYmdFromIso(row.createdAt) || 'unknown';
      if (!groupMap.has(d)) groupMap.set(d, []);
      groupMap.get(d)!.push(row);
    }
    const reviewGroups = [...groupMap.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, items]) => ({ date, items }));

    return {
      member: (mapRemoteSignupToUserRegistration(user) ?? user) as unknown as Record<string, unknown>,
      summary: {
        loginId: id,
        memberNo: user.memberNo?.trim() || null,
        role: user.role,
        displayName,
        name: isEmployer ? String(user.name || displayName).trim() : displayName,
        tradeName: isEmployer ? displayName : user.tradeName?.trim() || null,
        ...triple,
      },
      reviewGroups,
      receivedReviews: subjectReviews,
      date: dateYmd,
    };
  }
}

export { patchAdminMemberReview, deleteAdminMemberReview };
