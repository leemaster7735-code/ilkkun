/**
 * Node 공개 API — 승인(Active) 회원 가입 시 입력 주소 기준 시·도별 집계
 * (`mobile/server/index.mjs` GET /api/stats/signups-by-region)
 *
 * 호출 URL 후보를 순차 시도(운영 도메인 / 로컬 Node / 개발 시 Vite 프록시 동일 출처).
 */
import { getMemberAdminApiBase } from '../admin/memberSignupApi';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';

export type SignupRegionStatItem = {
  region: string;
  workerCount: number;
  employerCount: number;
  total: number;
};

export type SignupRegionStatsResponse = {
  items: SignupRegionStatItem[];
  totals: { workers: number; employers: number; members: number };
  generatedAt: string;
};

export type SignupRegionStatsFetchResult = {
  data: SignupRegionStatsResponse | null;
  /** 마지막으로 성공한 요청이면 true */
  ok: boolean;
  /** 마지막 오류 메시지(표시용) */
  error: string | null;
  /** 시도한 URL 목록 */
  attemptedUrls: string[];
};

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/$/, '')
    .replace(/\/api$/i, '');
}

function buildCandidateUrls(): string[] {
  const paths = ['/api/stats/signups-by-region', '/api/admin/stats/signups-by-region'];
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

function normalizeResponseBody(raw: unknown): SignupRegionStatsResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const itemsIn = o.items;
  const items: SignupRegionStatItem[] = Array.isArray(itemsIn)
    ? itemsIn
        .map((row): SignupRegionStatItem | null => {
          if (!row || typeof row !== 'object') return null;
          const r = row as Record<string, unknown>;
          const region = String(r.region ?? '').trim() || '기타';
          const workerCount = Math.max(0, Math.floor(Number(r.workerCount ?? r.worker_count ?? 0) || 0));
          const employerCount = Math.max(0, Math.floor(Number(r.employerCount ?? r.employer_count ?? 0) || 0));
          const total = Math.max(0, Math.floor(Number(r.total ?? workerCount + employerCount) || 0));
          return { region, workerCount, employerCount, total };
        })
        .filter((x): x is SignupRegionStatItem => x !== null)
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
    items,
    totals: { workers, employers, members },
    generatedAt,
  };
}

export async function fetchSignupRegionStatsAdmin(signal?: AbortSignal): Promise<SignupRegionStatsFetchResult> {
  const attemptedUrls = buildCandidateUrls();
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
    error: lastErr || '지역 통계 API 호출에 실패했습니다.',
    attemptedUrls,
  };
}

/** 차트 축 고정용 — 서버 `signupRegionStats.mjs` 와 동일 권역 키 */
export const DEFAULT_SIGNUP_REGION_ORDER = [
  '서울',
  '부산',
  '대구',
  '인천',
  '광주',
  '대전',
  '울산',
  '세종',
  '경기',
  '강원',
  '충북',
  '충남',
  '전북',
  '전남',
  '경북',
  '경남',
  '제주',
  '기타',
] as const;

export type RegionSignupChartRow = {
  name: string;
  workerCount: number;
  employerCount: number;
  total: number;
};

/** API 성공·실패와 관계없이 사용할 행 병합: 기본 시·도는 0으로 채우고, 응답에만 있는 권역은 뒤에 붙임 */
export function mergeSignupRegionsForChart(items: SignupRegionStatItem[]): RegionSignupChartRow[] {
  const byName = new Map<string, SignupRegionStatItem>();
  for (const it of items) {
    const key = String(it.region || '').trim() || '기타';
    byName.set(key, { ...it, region: key });
  }

  const rows: RegionSignupChartRow[] = [];

  for (const region of DEFAULT_SIGNUP_REGION_ORDER) {
    const hit = byName.get(region);
    byName.delete(region);
    rows.push({
      name: region,
      workerCount: hit?.workerCount ?? 0,
      employerCount: hit?.employerCount ?? 0,
      total: hit ? hit.total : 0,
    });
  }

  const rest = [...byName.values()].sort((a, b) => b.total - a.total || a.region.localeCompare(b.region, 'ko'));
  for (const hit of rest) {
    rows.push({
      name: hit.region,
      workerCount: hit.workerCount,
      employerCount: hit.employerCount,
      total: hit.total,
    });
  }

  return rows;
}
