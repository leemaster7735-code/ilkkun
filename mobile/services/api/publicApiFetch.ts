/**
 * 로그인 없이 읽어도 되는 공개 GET API용.
 * - `httpClient`는 회원 Bearer를 붙이는데, 배너 동기화는 비로그인·만료 토큰에서도 되어야 함.
 * - 베이스 URL 순서는 `@ilkkun/api` 의 `collectPublicApiBases` 와 동일.
 */
import { collectPublicApiBases, normalizeApiBaseUrl } from '@ilkkun/api';
import { safeCapacitorIsNativePlatform } from '../utils/capacitorSafe';
import { getApiBaseUrl } from './apiConfig';

export type FetchPublicApiJsonInit = RequestInit & {
  /**
   * 이 상태 코드도 성공으로 보고 본문 JSON 을 파싱합니다.
   * 예: 공지 `GET /api/mobile-page-notices` 는 PostgreSQL 미설정 시 503 이지만 `pages` 가 포함됩니다.
   */
  acceptStatuses?: readonly number[];
  /** 있으면 `collectPublicApiBases` 대신 이 순서로 베이스 시도(`bannerRepo` 등) */
  apiBases?: readonly string[];
};

/** PC 관리자가 저장하는 Node 와 브라우저가 로드 중인 호스트의 `/api` 를 맞추기 위함(VITE 고정 apex·www 불일치 방지). */
export function collectBannerSyncApiBases(getResolvedApiBase: () => string): string[] {
  if (typeof window === 'undefined' || safeCapacitorIsNativePlatform()) {
    return collectPublicApiBases(getResolvedApiBase);
  }
  const h = String(window.location.hostname || '').toLowerCase();
  /** 운영 웹 — 동일 오리진만 (다중 베이스 시도·잘못된 ilkkun_api_base 로 top/bottom 404·지연 방지) */
  if (h === 'ilkkun.store' || h.endsWith('.ilkkun.store')) {
    return [normalizeApiBaseUrl(`${window.location.origin.replace(/\/$/, '')}`)];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const t = normalizeApiBaseUrl(raw);
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  try {
    push(`${window.location.origin.replace(/\/$/, '')}`);
  } catch {
    /* ignore */
  }
  for (const b of collectPublicApiBases(getResolvedApiBase)) {
    push(b);
  }
  return out;
}

/** path 예: `/mobile-banners` (선행 슬래시 권장) */
export async function fetchPublicApiJson<T>(path: string, init?: FetchPublicApiJsonInit): Promise<T | null> {
  const p = path.startsWith('/') ? path : `/${path}`;
  const acceptStatuses = init?.acceptStatuses ?? [];
  const { acceptStatuses: _drop, apiBases: _basesDrop, ...restInit } = init ?? {};
  const bases =
    init?.apiBases && init.apiBases.length > 0
      ? [...init.apiBases]
      : collectPublicApiBases(getApiBaseUrl);
  let lastErr: unknown;
  for (const base of bases) {
    const url = `${base.replace(/\/$/, '')}${p}`;
    try {
      const res = await fetch(url, {
        ...restInit,
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-store',
          Pragma: 'no-cache',
          ...(restInit.headers as Record<string, string> | undefined),
        },
        signal: restInit.signal,
      });
      const okEnough = res.ok || acceptStatuses.includes(res.status);
      if (!okEnough) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        lastErr = new Error(`unexpected content-type ${ct}`);
        continue;
      }
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
    }
  }
  if (import.meta.env.DEV && lastErr) {
    console.warn('[fetchPublicApiJson]', path, lastErr);
  }
  return null;
}

/** 동기화 최적화용: ETag / Last-Modified 포함 (지원 서버에서만 의미 있음). */
export async function fetchPublicApiJsonWithMeta<T>(
  path: string,
  init?: FetchPublicApiJsonInit,
): Promise<{ data: T; etag: string | null; lastModified: string | null } | null> {
  const p = path.startsWith('/') ? path : `/${path}`;
  const acceptStatuses = init?.acceptStatuses ?? [];
  const { acceptStatuses: _drop, apiBases: _basesDrop, ...restInit } = init ?? {};
  const bases =
    init?.apiBases && init.apiBases.length > 0
      ? [...init.apiBases]
      : collectPublicApiBases(getApiBaseUrl);
  let lastErr: unknown;
  for (const base of bases) {
    const url = `${base.replace(/\/$/, '')}${p}`;
    try {
      const res = await fetch(url, {
        ...restInit,
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-store',
          Pragma: 'no-cache',
          ...(restInit.headers as Record<string, string> | undefined),
        },
        signal: restInit.signal,
      });
      const okEnough = res.ok || acceptStatuses.includes(res.status);
      if (!okEnough) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        lastErr = new Error(`unexpected content-type ${ct}`);
        continue;
      }
      const data = (await res.json()) as T;
      const etag = res.headers.get('etag');
      const lastModified = res.headers.get('last-modified');
      return {
        data,
        etag: etag?.trim() || null,
        lastModified: lastModified?.trim() || null,
      };
    } catch (e) {
      lastErr = e;
    }
  }
  if (import.meta.env.DEV && lastErr) {
    console.warn('[fetchPublicApiJsonWithMeta]', path, lastErr);
  }
  return null;
}
