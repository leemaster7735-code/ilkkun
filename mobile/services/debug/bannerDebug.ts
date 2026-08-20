/**
 * 메인·페이지 배너 디버그 로그.
 * - 개발 빌드(import.meta.env.DEV)에서 기본 ON
 * - 프로덕션/APK: DevTools 콘솔에서 `localStorage.setItem('ilkkun_banner_debug', '1')` 후 새로고침
 */
export function isBannerDebugEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('ilkkun_banner_debug') === '1';
  } catch {
    return false;
  }
}

const PREFIX = '[ilkkun-banner]';

export function logBannerDebug(
  scope: string,
  message: string,
  data?: Record<string, unknown>,
): void {
  if (!isBannerDebugEnabled()) return;
  if (data != null) {
    console.info(`${PREFIX}[${scope}] ${message}`, data);
  } else {
    console.info(`${PREFIX}[${scope}] ${message}`);
  }
}

export function logBannerDebugWarn(
  scope: string,
  message: string,
  data?: Record<string, unknown>,
): void {
  if (!isBannerDebugEnabled()) return;
  if (data != null) {
    console.warn(`${PREFIX}[${scope}] ${message}`, data);
  } else {
    console.warn(`${PREFIX}[${scope}] ${message}`);
  }
}
