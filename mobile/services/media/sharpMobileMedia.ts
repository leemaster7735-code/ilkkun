/**
 * 모바일 전역 — 배너·증명·매장 등 중요 이미지 선명도
 * CSS 클래스(`ilk-sharp-media`, `ilk-banner-img`)와 URL 보정을 한곳에서 관리.
 */

/**
 * 증명·매장·회원 사진 — 컨테이너 박스 꽉 채움(object-cover, mobile.theme.css).
 * 배너도 `SHARP_BANNER_IMG_CLASS`(cover) 사용.
 */
export const SHARP_MEDIA_IMG_CLASS = 'ilk-sharp-media';

/** 프레임 안 꽉 채움 + 선명도 (절대 배치용) */
export const PHOTO_FIT_IMG_CLASS =
  'ilk-sharp-media absolute inset-0 h-full w-full object-cover object-center';

/** 4:3 사진 프레임 (내정보·서류·등록 미리보기) */
export const PHOTO_FIT_FRAME_CLASS =
  'ilk-media-frame relative aspect-[4/3] overflow-hidden bg-[#0e1217]';

export const SHARP_BANNER_IMG_CLASS = 'ilk-banner-img';

export type SharpMediaUrlOptions = {
  /** 화면에 표시되는 CSS px (Retina 대비 원본 요청 힌트 — CDN·placeholder용) */
  displayPx?: number;
};

/** 외부 placeholder·CDN URL만 선명도 파라미터 보정. 자체 업로드는 원본 그대로 */
export function sharpMobileMediaUrl(raw: string, opts: SharpMediaUrlOptions = {}): string {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (u.startsWith('data:') || u.startsWith('blob:')) return u;

  const minW = Math.max(256, Math.round((opts.displayPx ?? 160) * (typeof devicePixelRatio === 'number' ? devicePixelRatio : 2)));

  if (u.includes('pravatar.cc')) {
    const size = Math.max(minW, 512);
    return u.includes('?') ? `${u}&size=${size}` : `${u}?size=${size}`;
  }
  if (u.includes('randomuser.me')) {
    return u.replace(/\?.*$/, '') + '?size=large';
  }
  if (u.includes('unsplash.com') && !/[?&]w=/.test(u)) {
    const w = Math.max(minW, 960);
    return u.includes('?') ? `${u}&w=${w}&q=90&auto=format` : `${u}?w=${w}&q=90&auto=format`;
  }

  return u;
}

export function mergeSharpMediaClass(className = '', variant: 'media' | 'banner' = 'media'): string {
  const base = variant === 'banner' ? SHARP_BANNER_IMG_CLASS : SHARP_MEDIA_IMG_CLASS;
  return className ? `${base} ${className}`.trim() : base;
}
