/**
 * `/api` 접미사 정규화 — 관리자·모바일 동일 규칙.
 */
export function normalizeApiBaseUrl(raw: string): string {
  const t = String(raw || '')
    .trim()
    .replace(/\/$/, '');
  if (!t) return '';
  return t.endsWith('/api') ? t : `${t}/api`;
}
