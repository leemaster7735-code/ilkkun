/** 따옴표·W/"weak" 접두 비교 정규화 — ETag 캐시 스킵 시 오탐 방지 */
export function normalizeEtagForCompare(raw: string | null | undefined): string {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  s = s.replace(/^W\//i, '').trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  return s;
}
