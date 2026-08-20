/**
 * 순위·평점 관련 순수 유틸리티.
 */

export function stableDemoRating(key) {
  const s = String(key || 'x');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.min(5, Math.round((3.5 + (Math.abs(h) % 16) * 0.1) * 10) / 10);
}

export function pickRating(raw, fallbackKey) {
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0 && n <= 5) return Math.round(n * 10) / 10;
  return stableDemoRating(fallbackKey);
}

/** 실시간매칭·관리자 상세 — 평점 없으면 0.0 (데모 평점 미사용) */
export function normalizeLiveMatchListingRating(...candidates) {
  for (const raw of candidates) {
    if (raw == null || raw === '') continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0 && n <= 5) return Math.round(n * 10) / 10;
  }
  return 0;
}
