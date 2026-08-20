/** Bearer `ilkkun-*` 세션 토큰 — 자동 로그인 ON: localStorage, OFF: sessionStorage(탭 단위) */
import { emitEvent, EVENT_TOPICS } from '@ilkkun/api';

const TOKEN_KEY = 'ilkkun_access_token';

export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function isValidMemberSessionToken(token: string | null | undefined): boolean {
  const t = String(token ?? '').trim();
  if (!t) return false;
  if (t.startsWith('ilkkun-')) return true;
  if (t.startsWith('eyJ') && t.split('.').length === 3) return true;
  return false;
}

export function hasStoredMemberSessionToken(): boolean {
  return isValidMemberSessionToken(getStoredAccessToken());
}

export function clearStoredAccessToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

/** 401 등으로 세션 무효 — 토큰 제거 + AuthContext·역할 UI 동기화 */
export function notifyAuthSessionStale(): void {
  clearStoredAccessToken();
  try {
    emitEvent(EVENT_TOPICS.AUTH_SESSION_STALE);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent('ilkkun-auth-session-stale'));
  } catch {
    /* ignore */
  }
}
