/**
 * 로그아웃·비로그인 APK 뒤로가기 — 회원 화면에 Guest 로 복원하지 않음.
 */
import { AppView } from '../../types';

const LOGGED_OUT_AUTH_SURFACES: ReadonlySet<AppView> = new Set([
  AppView.MOBILE_LOGIN,
  AppView.MOBILE_SPLASH,
  AppView.MOBILE_ROLE_SELECT,
  AppView.MOBILE_SIGNUP,
]);

export function isLoggedOutAuthSurface(view: AppView): boolean {
  return LOGGED_OUT_AUTH_SURFACES.has(view);
}

/** 비로그인에서 머물 수 있는 화면. 그 외는 로그인으로 되돌림. */
export function resolveLoggedOutView(view: AppView): AppView {
  return isLoggedOutAuthSurface(view) ? view : AppView.MOBILE_LOGIN;
}

/** 헤더 로그인명 — 비회원 폴백 Guest 는 비움. */
export function sanitizeDisplayLoginName(name: string): string {
  const n = String(name || '').trim();
  if (!n || /^guest$/i.test(n)) return '';
  return n;
}

/**
 * 하드웨어 뒤로가기 (비로그인).
 * - 로그인/스플래시: 앱 종료 확인
 * - 그 외: 로그인 화면만 (이전 회원 화면 복원 금지)
 */
export function resolveLoggedOutHardwareBack(current: AppView): 'exit' | 'login' {
  if (current === AppView.MOBILE_LOGIN || current === AppView.MOBILE_SPLASH) {
    return 'exit';
  }
  return 'login';
}
