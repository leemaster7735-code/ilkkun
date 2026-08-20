import { Capacitor } from '@capacitor/core';

/** Capacitor 미로드·예외 환경에서도 웹 번들이 깨지지 않도록 */
export function safeCapacitorIsNativePlatform(): boolean {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * API 베이스(`getApiBaseUrl`) 판별용 — `isNativePlatform()` 만으로는 일부 WebView·Capacitor 조합에서
 * false 가 되어 `https://localhost/api` 로 붙는 경우가 있습니다(운영 회원 DB가 아니라 빈 라우트 → 계속 로그인 실패).
 *
 * 순서: isNativePlatform → getPlatform(android|ios) → capacitor:// 또는 https://localhost(번들 패턴) 등.
 */
export function safeCapacitorIsNativeAppShell(): boolean {
  if (safeCapacitorIsNativePlatform()) return true;
  try {
    if (typeof Capacitor?.getPlatform === 'function') {
      const p = Capacitor.getPlatform();
      if (p === 'android' || p === 'ios') return true;
    }
  } catch {
    /* ignore */
  }
  if (typeof window === 'undefined') return false;
  try {
    const { protocol, hostname } = window.location;
    if (protocol === 'capacitor:') return true;
    if (import.meta.env.DEV) return false;

    /** Android 에서 `hostname: localhost` + `androidScheme: https` — 브라우저 탭의 localhost 와 구분해 보조 */
    if (hostname === 'localhost' && protocol === 'https:') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      if (/Android/i.test(ua) && /\bwv\b/i.test(ua)) return true;
      if (typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined') return true;
    }
    if (hostname === 'localhost' && protocol === 'http:' && /\bAndroid\b/i.test(navigator?.userAgent || '')) {
      return typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined';
    }
  } catch {
    /* ignore */
  }
  return false;
}
