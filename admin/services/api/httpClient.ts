import { ILKKUN_DEFAULT_PUBLIC_API_ORIGIN, normalizeApiBaseUrl } from '@ilkkun/api';
import { resolveViteAdminBearer } from './adminBearerResolve';
import { mergeFetchHeaderRecords } from './mergeFetchHeaderRecords';
import { latin1SafeHeaderValue } from './latin1SafeHeader';

/**
 * 공통 API 통신을 위한 HttpClient (Auth 연동)
 * 관리자·Node 연동은 **axios 없이** `fetch` + `resolveViteAdminBearer()` 헤더만 사용합니다.
 *
 * Vite 빌드에서는 `process.env.API_BASE_URL`이 주입되지 않아 기본값만 쓰이던 경우가 많았습니다.
 * 배포(.env)의 `VITE_CONFIG_API_BASE_URL`(예: https://ilkkun.store/api)을 우선 사용합니다.
 */
function resolveApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const h = String(window.location.hostname || '').toLowerCase();
    if (h === 'admin.ilkkun.store' || h.endsWith('.admin.ilkkun.store')) {
      const o = window.location.origin.replace(/\/$/, '');
      return `${o}/api`;
    }
  }
  const env = import.meta.env as Record<string, string | undefined>;
  const config = (env.VITE_CONFIG_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (config) return config;
  const admin = (env.VITE_ADMIN_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (admin) {
    if (admin.endsWith('/api')) return admin;
    return `${admin}/api`;
  }
  try {
    const fromProcess = (typeof process !== 'undefined' && (process as { env?: { API_BASE_URL?: string } }).env?.API_BASE_URL) || '';
    if (String(fromProcess).trim()) return String(fromProcess).trim().replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
}

/** 요청 시마다 계산 — 관리자 탭에서 `VITE_*` 가 ilkkun.store 를 가리켜도 동일 오리진으로 덮어씀 */
function getApiBaseUrlForRequest(): string {
  return resolveApiBaseUrl();
}
const DEFAULT_TIMEOUT = 10000;

interface RequestOptions extends RequestInit {
  timeout?: number;
}

function resolveAuthHeader(): Record<string, string> {
  const adminBearer = resolveViteAdminBearer();
  if (adminBearer) {
    return {
      Authorization: `Bearer ${adminBearer}`,
      'X-Ilkkun-Admin-Token': adminBearer,
      'X-Ilkkun-Admin': adminBearer,
    };
  }
  const token = latin1SafeHeaderValue(localStorage.getItem('ilkkun_access_token') || '');
  if (token) return { Authorization: `Bearer ${token}` };
  return {};
}

export const httpClient = async (endpoint: string, options: RequestOptions = {}) => {
  const { timeout = DEFAULT_TIMEOUT, ...customConfig } = options;
  const hadAdminBearerForRequest = Boolean(resolveViteAdminBearer());

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  const headers = mergeFetchHeaderRecords(
    { 'Content-Type': 'application/json', ...resolveAuthHeader() },
    customConfig.headers,
  );

  const config: RequestInit = {
    ...customConfig,
    headers,
    signal: customConfig.signal || controller.signal,
  };

  try {
    const response = await fetch(`${getApiBaseUrlForRequest()}${endpoint}`, config);
    clearTimeout(id);

    if (response.status === 401 && !hadAdminBearerForRequest) {
      // 관리자 Bearer 요청 401은 회원 JWT와 무관 — 잘못 지우면 다른 화면까지 연쇄 실패
      localStorage.removeItem('ilkkun_access_token');
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || 'API Request Failed');
    }

    return response.status === 204 ? null : await response.json();
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Request Timeout', { cause: error });
    }
    throw error;
  }
};
