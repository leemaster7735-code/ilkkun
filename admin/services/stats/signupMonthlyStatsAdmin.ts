/**
 * Node 공개 API — 승인(Active, 또는 env 시 Pending 포함) 회원의 가입일(`profile.date`) 연·월별 신규 집계
 * (`mobile/server/index.mjs` GET /api/stats/signups-by-month?year=)
 */
import { getMemberAdminApiBase } from '../admin/memberSignupApi';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';

export type SignupMonthlyStatRow = {
  month: number;
  workerCount: number;
  employerCount: number;
  total: number;
};

export type SignupMonthlyStatsResponse = {
  year: number;
  months: SignupMonthlyStatRow[];
  totals: { workers: number; employers: number; members: number };
  generatedAt: string;
};

export type SignupMonthlyStatsFetchResult = {
  data: SignupMonthlyStatsResponse | null;
  ok: boolean;
  error: string | null;
  attemptedUrls: string[];
};

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/$/, '')
    .replace(/\/api$/i, '');
}

function withYear(path: string, year: number): string {
  const y = Math.floor(Number(year)) || new Date().getFullYear();
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}year=${encodeURIComponent(String(y))}`;
}

function buildCandidateUrls(year: number): string[] {
  const paths = [
    withYear('/api/stats/signups-by-month', year),
    withYear('/api/admin/stats/signups-by-month', year),
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  const push = (u: string) => {
    const t = u.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    urls.push(t);
  };

  const configured = normalizeOrigin(getMemberAdminApiBase());

  for (const path of paths) {
    if (configured) {
      push(`${configured}${path}`);
    }
  }

  if (typeof window !== 'undefined') {
    const { protocol } = window.location;
    if (protocol === 'http:' || protocol === 'https:') {
      for (const path of paths) {
        push(`${window.location.origin}${path}`);
      }
    }
  }

  if ((import.meta.env as Record<string, unknown>).DEV) {
    for (const path of paths) {
      push(`http://127.0.0.1:8888${path}`);
      push(`http://localhost:8888${path}`);
    }
  }

  return urls;
}

function normalizeResponseBody(raw: unknown): SignupMonthlyStatsResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const year = Math.floor(Number(o.year ?? new Date().getFullYear())) || new Date().getFullYear();
  const monthsIn = o.months;
  const months: SignupMonthlyStatRow[] = Array.isArray(monthsIn)
    ? monthsIn
        .map((row): SignupMonthlyStatRow | null => {
          if (!row || typeof row !== 'object') return null;
          const r = row as Record<string, unknown>;
          const month = Math.max(1, Math.min(12, Math.floor(Number(r.month ?? 0) || 0)));
          const workerCount = Math.max(0, Math.floor(Number(r.workerCount ?? r.worker_count ?? 0) || 0));
          const employerCount = Math.max(0, Math.floor(Number(r.employerCount ?? r.employer_count ?? 0) || 0));
          const total = Math.max(0, Math.floor(Number(r.total ?? workerCount + employerCount) || 0));
          return { month: month || 1, workerCount, employerCount, total };
        })
        .filter((x): x is SignupMonthlyStatRow => x !== null)
    : [];

  const totalsRaw = o.totals && typeof o.totals === 'object' ? (o.totals as Record<string, unknown>) : {};
  const workers = Math.max(0, Math.floor(Number(totalsRaw.workers ?? 0) || 0));
  const employers = Math.max(0, Math.floor(Number(totalsRaw.employers ?? 0) || 0));
  const members = Math.max(0, Math.floor(Number(totalsRaw.members ?? workers + employers) || 0));

  const generatedAt =
    typeof o.generatedAt === 'string' && o.generatedAt.trim()
      ? o.generatedAt.trim()
      : new Date().toISOString();

  return {
    year,
    months: months.length >= 12 ? months.slice(0, 12) : months,
    totals: { workers, employers, members },
    generatedAt,
  };
}

export async function fetchSignupMonthlyStatsAdmin(
  year: number,
  signal?: AbortSignal,
): Promise<SignupMonthlyStatsFetchResult> {
  const attemptedUrls = buildCandidateUrls(year);
  if (attemptedUrls.length === 0) {
    return { data: null, ok: false, error: '호출할 API URL 이 없습니다.', attemptedUrls: [] };
  }

  const h: Record<string, string> = { Accept: 'application/json' };
  mergeNodeAdminAuthHeaders(h);

  let lastErr = '';

  for (const url of attemptedUrls) {
    try {
      const res = await fetch(url, { signal, headers: h, cache: 'no-store', mode: 'cors' });
      const text = await res.text();
      if (!res.ok) {
        lastErr = `${url} → HTTP ${res.status}`;
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        lastErr = `${url} → JSON 파싱 실패`;
        continue;
      }
      const normalized = normalizeResponseBody(parsed);
      if (!normalized) {
        lastErr = `${url} → 응답 형식 오류`;
        continue;
      }
      return { data: normalized, ok: true, error: null, attemptedUrls };
    } catch (e) {
      lastErr = `${url} → ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  return {
    data: null,
    ok: false,
    error: lastErr || '월별 통계 API 호출에 실패했습니다.',
    attemptedUrls,
  };
}
