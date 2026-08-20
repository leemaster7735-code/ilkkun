/**
 * 앱 간 이동(모바일 ↔ PC관리자) 전용 유틸
 * - react-router-dom 없이도 동작
 * - Vite BASE_URL(서브디렉토리 배포) 대응
 * - 디자인/기능에는 영향 없음 (단순 네비게이션만 담당)
 */

function getBaseUrl(): string {
  // Vite: import.meta.env.BASE_URL (예: '/', '/app/')
  const base = (import.meta as any)?.env?.BASE_URL;
  if (typeof base === 'string' && base.length > 0) return base;
  return '/';
}

function joinBase(path: string): string {
  const base = getBaseUrl();
  const baseNorm = base.endsWith('/') ? base.slice(0, -1) : base;
  const pathNorm = path.startsWith('/') ? path : `/${path}`;
  return `${baseNorm}${pathNorm}` || '/';
}

export function goto(path: string) {
  window.location.assign(joinBase(path));
}

export function gotoMobile() {
  // MPA: mobile.html 로 이동
  goto('/mobile.html');
}

export function gotoAdmin() {
  // 운영: 서브도메인(admin.ilkkun.store) 전용 — 빌드 시 VITE_PC_ADMIN_ORIGIN 설정
  const origin = String((import.meta as any)?.env?.VITE_PC_ADMIN_ORIGIN || '').trim();
  if (origin) {
    const base = origin.replace(/\/+$/, '');
    window.location.assign(`${base}/admin.html`);
    return;
  }
  goto('/admin.html');
}

export function gotoMain() {
  // 통합(App.tsx) 화면 또는 루트 랜딩
  goto('/');
}

export function isMobileHtml() {
  return window.location.pathname.endsWith('/mobile.html') || window.location.pathname.endsWith('mobile.html');
}

export function isAdminHtml() {
  return window.location.pathname.endsWith('/admin.html') || window.location.pathname.endsWith('admin.html');
}

/**
 * "현재 페이지" 기준으로 가장 자연스러운 로그아웃/전환 경로를 선택
 */
export function smartLogoutTarget() {
  if (isAdminHtml()) return gotoMobile;
  if (isMobileHtml()) return gotoMain;
  return gotoMain;
}
