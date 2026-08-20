import {
  HEADER_BASE,
  RATING_BADGE_VISIBLE,
  SHARED_ADDRESS_BADGE,
  type HeaderThemeClasses,
  type PageAccent,
  type TitleBarAccent,
  menuTitleBarAccentFromHeader,
  type MenuTitleBarAccent,
} from '../../../utils/pageTheme/pageThemeTypes';

export const GUJIK_HEADER_CONTAINER = `bg-gradient-to-b from-cyan-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const GUJIK_PAGE_ACCENT: PageAccent = {
  borderSoft: 'border-cyan-500/15',
  icon: 'text-cyan-300',
  selectBorder: 'border-cyan-500/15 focus:border-cyan-400',
  chipActive: 'bg-cyan-500/80 border-cyan-300 text-white shadow-[0_0_6px_rgba(6,182,212,0.18)]',
  actionBtn: 'bg-cyan-500/90 hover:bg-cyan-500 shadow-cyan-500/10',
  hoverText: 'hover:text-cyan-300',
  payBadge: 'bg-cyan-500/10 border-cyan-500/25 text-cyan-400',
  panelBorder: 'border-cyan-500/15',
  infoBadge: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
  infoDot: 'bg-cyan-400',
  statusIdle: 'text-cyan-400 border-cyan-500/40 bg-slate-950',
  periodNegotiable: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
  reviewBtn: RATING_BADGE_VISIBLE,
  urgentBadge: 'bg-cyan-400/90 text-white border-l border-b border-cyan-200/80',
  addressBadge: SHARED_ADDRESS_BADGE,
};

export const GUJIK_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-cyan-300',
  user: 'text-cyan-300',
  badge: 'bg-cyan-500/10 border-cyan-400/30',
};

export const GUJIK_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(GUJIK_HEADER_THEME);

export const GUJIK_TITLE_BAR_ACCENT: TitleBarAccent = {
  bar: 'from-cyan-950/85 via-slate-950 to-cyan-950/85',
  glow: 'from-cyan-300/0 via-cyan-300/65 to-cyan-300/0',
  ring: 'border-cyan-400/35',
  text: 'from-cyan-100 via-white to-cyan-200',
  side: 'via-cyan-300/40',
  dot: 'bg-cyan-300',
};

/** 구직 목록·상세 카드 컨테이너와 동일 배경 */
export const GUJIK_PANEL_CONTAINER_BG = 'bg-slate-900';

/** 제목바 바깥 컨테이너 — 좌·우 대칭 곡선 (margin 은 shell 패딩으로 분리) */
export const GUJIK_SUBTITLE_BAR_FRAME = 'rounded-md border border-white/70';

/** 제목바 가로 풀사이즈 — 좌우 여백 없음 (w-full 과 margin 은 분리 유지) */
export const GUJIK_SUBTITLE_BAR_OUTER_PAD = 'box-border w-full max-w-none shrink-0';
