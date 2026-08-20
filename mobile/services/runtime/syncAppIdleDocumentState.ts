/**
 * 유휴(AI OFF + 진행 MH 없음) 시 document 루트 마커 — 전역 장식 애니메이션·GPU 절감.
 * `data-doc-hidden` 은 MobileAppShell(탭 숨김)과 함께 사용.
 */
export function syncAppIdleDocumentState(idle: boolean): void {
  if (typeof document === 'undefined') return;
  if (idle) {
    document.documentElement.setAttribute('data-app-idle', '1');
  } else {
    document.documentElement.removeAttribute('data-app-idle');
  }
}

export function clearAppIdleDocumentState(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.removeAttribute('data-app-idle');
}
