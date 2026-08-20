/** Tailwind 악센트 클래스 묶음 — 구인·구직·일당·아르바이트·기타 서브페이지 공통 */
export type PageAccent = {
  borderSoft: string;
  icon: string;
  selectBorder: string;
  chipActive: string;
  actionBtn: string;
  hoverText: string;
  payBadge: string;
  panelBorder: string;
  infoBadge: string;
  infoDot: string;
  statusIdle: string;
  periodNegotiable: string;
  reviewBtn: string;
  urgentBadge: string;
  addressBadge: string;
};

export type HeaderThemeClasses = {
  title: string;
  user: string;
  badge: string;
};

export type TitleBarAccent = {
  bar: string;
  glow: string;
  ring: string;
  text: string;
  side: string;
  dot: string;
};

/** 메뉴 제목바 글자·아이콘 악센트 — `menuTitleBarChrome` 과 함께 사용 */
export type MenuTitleBarAccent = {
  activeBorder?: string;
  activeText?: string;
  detailText?: string;
  leadIcon?: string;
};

export function menuTitleBarAccentFromHeader(header: HeaderThemeClasses): MenuTitleBarAccent {
  return {
    detailText: header.title,
    leadIcon: header.title,
    activeText: header.title,
  };
}

export type RecruitMenuPage = '구인' | '구직' | '일당' | '아르바이트';

export const HEADER_BASE = 'backdrop-blur-xl border-b border-white/10';

/** 평점 뱃지 — 페이지 악센트와 무관하게 항상 고대비(앰버) */
export const RATING_BADGE_VISIBLE =
  'border-amber-400/95 bg-amber-500/50 text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.45)] hover:bg-amber-500/65 hover:border-amber-300';

export const SHARED_ADDRESS_BADGE =
  'bg-slate-950 border border-amber-400/90 text-white shadow-none';
