/**
 * Node(ilkkun-mail-server) 등 `/api/*` 경로용 베이스.
 * 모바일 `apiConfig`와 동일 규칙: localStorage `ilkkun_api_base` → 없으면 현재 오리진 + `/api`
 */
import { normalizeApiBaseUrl } from '@ilkkun/api';

export function getApiBaseUrl(): string {
  try {
    if (typeof window !== 'undefined') {
      const ls = localStorage.getItem('ilkkun_api_base');
      if (ls && ls.trim()) {
        return normalizeApiBaseUrl(ls);
      }
      return `${window.location.origin.replace(/\/$/, '')}/api`;
    }
  } catch {
    /* ignore */
  }
  const env = typeof process !== 'undefined' ? process.env.API_BASE_URL : '';
  if (env && String(env).trim()) {
    return normalizeApiBaseUrl(String(env));
  }
  return 'http://127.0.0.1:8888/api';
}
