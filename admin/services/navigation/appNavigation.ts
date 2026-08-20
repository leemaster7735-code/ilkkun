/**
 * 앱 내 "모바일" / "관리자" 화면 전환을 안전하게 처리하는 유틸.
 *
 * - react-router-dom 없이도 동작
 * - Vite BASE_URL(서브경로 배포) 환경에서도 안전
 */

const normalizeBase = (base: string) => {
  if (!base) return '/';
  return base.endsWith('/') ? base : `${base}/`;
};

const getBaseUrl = () => {
  // Vite 환경
  const viteBase = (import.meta as any)?.env?.BASE_URL;
  if (typeof viteBase === 'string') return normalizeBase(viteBase);
  return '/';
};

/**
 * "admin.html" 같은 html 엔트리 파일로 이동할 수 있는 URL을 만든다.
 */
export const buildEntryUrl = (entryHtml: string) => {
  const base = getBaseUrl();
  // entryHtml이 "/"로 시작하면 그대로, 아니면 base를 붙임
  if (entryHtml.startsWith('/')) return entryHtml;
  return `${base}${entryHtml}`;
};

export const goToMobile = () => {
  window.location.href = buildEntryUrl('mobile.html');
};

export const goToAdmin = () => {
  window.location.href = buildEntryUrl('admin.html');
};

export const goToIndex = () => {
  window.location.href = buildEntryUrl('index.html');
};
