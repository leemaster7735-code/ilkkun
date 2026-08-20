/**
 * 공통 API 통신을 위한 HttpClient (Auth 연동)
 * 베이스 URL: `getApiBaseUrl()` — 설정 요약은 `deployConfig.ts`
 */

import { getApiBaseUrl } from './apiConfig';
import {
  getStoredAccessToken,
  isValidMemberSessionToken,
  notifyAuthSessionStale,
} from './authToken';
import {
  formatListIfNoneMatch,
  readListSigFromResponseHeaders,
} from './listRequestConditional';
import { tracePerf } from '../debug/perfTrace';
import { noteServerTimeIso } from '../time/serverClock';

const DEFAULT_TIMEOUT = 10000;

interface RequestOptions extends RequestInit {
  timeout?: number;
  /**
   * GET·본문 없음: 502/503/504/429 및 일시적 네트워크 실패 시 짧게 재시도 (기본 true).
   * POST/PATCH 등은 `retry: false` 가 기본 동작에 가깝도록 body 있으면 재시도 안 함.
   */
  retry?: boolean;
  /** GET /api/jobs ifSig — 304·unchanged·X-List-Sig 메타 반환 */
  returnMeta?: boolean;
  /** 목록 GET — 직전 X-List-Sig 를 If-None-Match 로 전송(unchanged 시 본문 생략) */
  listIfMatch?: string;
}

export type HttpClientMetaResult<T = unknown> = {
  body: T;
  unchanged: boolean;
  listSig: string | null;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetriableHttpStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 429;
}

function isLikelyNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /Failed to fetch|NetworkError|Load failed|network error/i.test(msg);
}

type ErrWithStatus = Error & { status?: number };

/** 구인·구직·일당·아르바이트·심부름 목록·단건 GET — 서버는 비로그인 허용 */
function isPublicRecruitMenuReadGet(path: string, method: string): boolean {
  if (method !== 'GET') return false;
  const p = String(path || '').split('?')[0];
  const menuRoots = ['/guin', '/gujik', '/daily', '/alba', '/errand'] as const;
  if (menuRoots.includes(p as (typeof menuRoots)[number])) return true;
  for (const root of menuRoots) {
    if (!p.startsWith(`${root}/`)) continue;
    const rest = p.slice(root.length + 1);
    if (rest && !rest.includes('/') && rest !== 'matches') return true;
  }
  return false;
}

/** Bearer `ilkkun-*` 세션 토큰 필요 경로 — 토큰 없으면 fetch 생략(401 루프 방지) */
function memberSessionTokenRequired(endpoint: string, method: string): boolean {
  const path = String(endpoint || '').split('?')[0];
  if (isPublicRecruitMenuReadGet(path, method)) return false;
  if (path.includes('/admin/')) return false;
  if (path.startsWith('/stats/signups')) return false;
  if (path.startsWith('/mobile-banners')) return false;
  if (path.startsWith('/mobile-page-banners')) return false;
  if (path.startsWith('/mobile-page-notices')) return false;
  if (path.startsWith('/registrations') && !path.includes('/login')) {
    return false;
  }
  if (path.startsWith('/auth/login') || path.startsWith('/auth/sms')) return false;
    return (
    path.startsWith('/jobs') ||
    path.startsWith('/guin') ||
    path.startsWith('/auction') ||
    path.startsWith('/errand') ||
    path.startsWith('/driver') ||
    path.startsWith('/alba') ||
    path.startsWith('/daily') ||
    path.startsWith('/store-transfer') ||
    path.startsWith('/lease') ||
    path.startsWith('/seekers') ||
    path.startsWith('/users') ||
    path.startsWith('/match') ||
    path.startsWith('/community') ||
    path.startsWith('/trade-chat') ||
    path.startsWith('/push')
  );
}

export const httpClient = async (
  endpoint: string,
  options: RequestOptions = {},
): Promise<unknown> => {
  const {
    timeout = DEFAULT_TIMEOUT,
    retry: retryOpt,
    returnMeta,
    listIfMatch,
    ...customConfig
  } = options;
  const method = String(customConfig.method || 'GET').toUpperCase();
  const path = String(endpoint || '');
  const isAdminApiPath = path.includes('/admin/');
  const hasBody = customConfig.body != null && customConfig.body !== '';
  const token = getStoredAccessToken();
  if (memberSessionTokenRequired(path, method) && !isValidMemberSessionToken(token)) {
    const err: ErrWithStatus = Object.assign(new Error('로그인이 필요합니다.'), {
      status: 401,
      code: 'AUTH_TOKEN_MISSING',
    });
    throw err;
  }
  const allowRetry = retryOpt !== false && method === 'GET' && !hasBody;
  const maxAttempts = allowRetry ? 3 : 1;
  const userSignal = customConfig.signal;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (userSignal?.aborted) {
      throw new Error('Request aborted');
    }

    const controller = new AbortController();
    const onUserAbort = () => controller.abort();
    if (userSignal) {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
    const tid = setTimeout(() => controller.abort(), timeout);

    const authHeader =
      token && isValidMemberSessionToken(token)
        ? { Authorization: `Bearer ${token}` }
        : {};
    const ifNoneMatch =
      method === 'GET' && listIfMatch ? formatListIfNoneMatch(listIfMatch) : undefined;
    const headers = {
      'Content-Type': 'application/json',
      ...(method === 'GET'
        ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
        : {}),
      ...(ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : {}),
      ...authHeader,
      ...(customConfig.headers as Record<string, string>),
    };

    try {
      const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
        ...customConfig,
        ...(method === 'GET' ? { cache: 'no-store' as RequestCache } : {}),
        headers,
        signal: controller.signal,
      });
      clearTimeout(tid);
      if (userSignal) userSignal.removeEventListener('abort', onUserAbort);

      if (response.status === 401 && !isAdminApiPath && isValidMemberSessionToken(token)) {
        notifyAuthSessionStale();
      }

      const listSig = readListSigFromResponseHeaders(response.headers);
      if (response.status === 304) {
        if (returnMeta) {
          return { body: null, unchanged: true, listSig } satisfies HttpClientMetaResult;
        }
        return null;
      }

      if (!response.ok) {
        const errorData = (await response.json().catch(() => ({}))) as {
          message?: string;
          detail?: string;
        };
        if (isRetriableHttpStatus(response.status) && attempt < maxAttempts) {
          await sleep(320 * attempt);
          continue;
        }
        const baseMsg = errorData.message || 'API Request Failed';
        const detail = String(errorData.detail || '').trim();
        const err: ErrWithStatus = Object.assign(
          new Error(detail ? `${baseMsg}\n${detail}` : baseMsg),
          { status: response.status },
        );
        throw err;
      }

      const json = response.status === 204 ? null : await response.json();
      // 서버 시계 오프셋 학습 — 매칭 카운트다운을 서버 기준으로 정렬(기기 시계 편차 보정).
      try {
        const bodyServerTime =
          json && typeof json === 'object' && !Array.isArray(json)
            ? (json as { serverTime?: unknown }).serverTime
            : undefined;
        if (typeof bodyServerTime === 'string') {
          noteServerTimeIso(bodyServerTime);
        } else {
          const dateHeader = response.headers.get('Date');
          if (dateHeader) noteServerTimeIso(dateHeader);
        }
      } catch {
        /* ignore */
      }
      if (method === 'GET') {
        tracePerf('http', path.split('?')[0] || path);
      }
      const unchangedBody =
        json &&
        typeof json === 'object' &&
        !Array.isArray(json) &&
        (json as { unchanged?: boolean }).unchanged === true;
      if (returnMeta) {
        return {
          body: json,
          unchanged: !!unchangedBody,
          listSig,
        } satisfies HttpClientMetaResult;
      }
      return json;
    } catch (error: unknown) {
      clearTimeout(tid);
      if (userSignal) userSignal.removeEventListener('abort', onUserAbort);

      if (error instanceof Error && error.name === 'AbortError') {
        if (userSignal?.aborted) throw new Error('Request aborted');
        throw new Error('Request Timeout');
      }

      lastError = error;
      const status = (error as ErrWithStatus)?.status;
      if (attempt < maxAttempts && allowRetry && (status === undefined || isRetriableHttpStatus(Number(status)))) {
        if (status === undefined && !isLikelyNetworkFailure(error)) {
          throw error;
        }
        if (status !== undefined && !isRetriableHttpStatus(Number(status))) {
          throw error;
        }
        await sleep(320 * attempt);
        continue;
      }
      throw error;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error('API Request Failed');
};
