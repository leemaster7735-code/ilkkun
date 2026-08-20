/**
 * 부동산 목록 · 신규/전체 회원 카드 썸네일 공통 규격.
 * 정사각 프레임 + 둥근 모서리, 이미지는 비율 유지(object-contain)로 왜곡·잘림 방지.
 * 테두리 색은 사용처에서 `border border-white/10` 또는 역할별 색을 덧씀.
 */
export const ADMIN_SQUARE_THUMB_BOX =
  'relative aspect-square shrink-0 overflow-hidden rounded-2xl bg-slate-950/90 w-full max-w-[200px] sm:max-w-[220px] md:h-28 md:w-28 md:max-w-none lg:h-32 lg:w-32';

export const ADMIN_SQUARE_THUMB_IMG = 'h-full w-full object-contain object-center';

/** 회원·서류·매장 사진 4:3 프레임 — 모바일 내정보와 동일하게 전체 표시 */
export const ADMIN_PHOTO_FIT_FRAME =
  'relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-black/40';

export const ADMIN_PHOTO_FIT_IMG =
  'absolute inset-0 h-full w-full object-contain object-center';
