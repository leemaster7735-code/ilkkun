/**
 * 서브 메뉴(구인·구직·일당 등 `SubPageView`의 `title`)별로 localStorage 키를 분리합니다.
 *
 * 계정 공통 값(로그인 토큰, 회원 프로필, 결제 등록 카드, 포인트 잔액 등)은 이 모듈을 쓰지 말고
 * 기존 전역 키를 유지하세요.
 */

const KEY_PREFIX = 'ilkkun_m::';
const KEY_MAX = 200;

function segment(pageTitle: string): string {
  const t = String(pageTitle ?? '').trim() || 'default';
  const enc = encodeURIComponent(t);
  return enc.length > 120 ? enc.slice(0, 120) : enc;
}

/** `pageTitle` + 논리 키 → localStorage 실제 키 */
export function menuScopedLocalKey(pageTitle: string, logicalKey: string): string {
  const log = String(logicalKey || '').trim() || 'kv';
  const raw = `${KEY_PREFIX}${segment(pageTitle)}::${log}`;
  return raw.length > KEY_MAX ? raw.slice(0, KEY_MAX) : raw;
}

export function menuScopedGetItem(pageTitle: string, logicalKey: string): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(menuScopedLocalKey(pageTitle, logicalKey));
}

export function menuScopedSetItem(pageTitle: string, logicalKey: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(menuScopedLocalKey(pageTitle, logicalKey), value);
  } catch {
    /* quota */
  }
}

export function menuScopedRemoveItem(pageTitle: string, logicalKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(menuScopedLocalKey(pageTitle, logicalKey));
  } catch {
    /* ignore */
  }
}
