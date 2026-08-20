/**
 * 모바일 광고 표시·업로드 권장 규격 (맛대맛 슬라이드와 동일 선명도 기준)
 *
 * 업로드: PC 관리자 → 광고관리. JPEG 권장, PNG 가능(용량↑).
 * Retina(3x) 기준 가로 1200px 이상 원본 권장.
 */

export type BannerDisplayKind = 'home' | 'page';

export const BANNER_DISPLAY_SPEC = {
  /** 홈 상단·하단 (MobileDashboard) — aspect 2:1 */
  home: {
    width: 1200,
    height: 600,
    aspectRatio: '2 / 1' as const,
    label: '1200×600 (2:1)',
    adminHint: '1200×600 (2:1) 권장 — 홈 상·하단',
  },
  /** 구인·구직 등 페이지 상단 스트립 — aspect 24:5 */
  page: {
    width: 1200,
    height: 250,
    aspectRatio: '24 / 5' as const,
    label: '1200×250 (24:5)',
    adminHint: '1200×250 (24:5) 권장 — 페이지 배너',
  },
} as const;

export function getBannerDisplaySpec(kind: BannerDisplayKind) {
  return BANNER_DISPLAY_SPEC[kind];
}

/** `<img sizes>` — 풀폭 배너 */
export const BANNER_IMG_SIZES = '(max-width: 480px) 100vw, 1200px';
