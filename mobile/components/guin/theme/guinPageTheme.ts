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

export const GUIN_HEADER_CONTAINER = `bg-gradient-to-b from-blue-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const GUIN_PAGE_ACCENT: PageAccent = {
  borderSoft: 'border-blue-500/15',
  icon: 'text-blue-300',
  selectBorder: 'border-blue-500/15 focus:border-blue-400',
  chipActive: 'bg-blue-500/80 border-blue-300 text-white shadow-[0_0_6px_rgba(59,130,246,0.18)]',
  actionBtn: 'bg-blue-500/90 hover:bg-blue-500 shadow-blue-500/10',
  hoverText: 'hover:text-blue-300',
  payBadge: 'bg-blue-500/10 border-blue-500/25 text-blue-300',
  panelBorder: 'border-blue-500/15',
  infoBadge: 'bg-blue-500/15 border-blue-500/30 text-blue-300',
  infoDot: 'bg-blue-300',
  statusIdle: 'text-blue-300 border-blue-500/40 bg-slate-950',
  periodNegotiable: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
  reviewBtn: RATING_BADGE_VISIBLE,
  urgentBadge: 'bg-blue-400/90 text-white border-l border-b border-blue-200/80',
  addressBadge: SHARED_ADDRESS_BADGE,
};

export const GUIN_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-blue-300',
  user: 'text-blue-300',
  badge: 'bg-blue-500/10 border-blue-400/30',
};

export const GUIN_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent = menuTitleBarAccentFromHeader(GUIN_HEADER_THEME);

export const GUIN_TITLE_BAR_ACCENT: TitleBarAccent = {
  bar: 'from-blue-950/85 via-slate-950 to-blue-950/85',
  glow: 'from-blue-300/0 via-blue-300/65 to-blue-300/0',
  ring: 'border-blue-400/35',
  text: 'from-blue-100 via-white to-blue-200',
  side: 'via-blue-300/40',
  dot: 'bg-blue-300',
};

/** 구인 목록·상세 카드 컨테이너와 동일 배경 */
export const GUIN_PANEL_CONTAINER_BG = 'bg-slate-900';

/** 구인 목록 — 매칭중 정적 노랑 테두리(반짝 없음) */
export const GUIN_LISTING_CARD_BORDER_MATCHING =
  'border-[3px] border-amber-300 shadow-xl shadow-[0_0_12px_rgba(245,158,11,0.12)]';

/** 구인 목록 — 기본·대기중 테두리 */
export const GUIN_LISTING_CARD_BORDER_DEFAULT = 'border-[3px] border-white/60 shadow-xl';

/** 제목바 바깥 컨테이너 — 좌·우 대칭 곡선 (margin 은 shell 패딩으로 분리) */
export const GUIN_SUBTITLE_BAR_FRAME = 'rounded-md border border-white/70';

/** 제목바 가로 풀사이즈 — 좌우 여백 없음 (w-full 과 margin 은 분리 유지) */
export const GUIN_SUBTITLE_BAR_OUTER_PAD = 'box-border w-full max-w-none shrink-0';
