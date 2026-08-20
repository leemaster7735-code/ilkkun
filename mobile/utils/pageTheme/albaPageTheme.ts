import {
  HEADER_BASE,
  RATING_BADGE_VISIBLE,
  SHARED_ADDRESS_BADGE,
  type HeaderThemeClasses,
  type PageAccent,
  type TitleBarAccent,
  menuTitleBarAccentFromHeader,
  type MenuTitleBarAccent,
} from './pageThemeTypes';

export const ALBA_HEADER_CONTAINER = `bg-gradient-to-b from-orange-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const ALBA_PAGE_ACCENT: PageAccent = {
  borderSoft: 'border-orange-500/15',
  icon: 'text-orange-300',
  selectBorder: 'border-orange-500/15 focus:border-orange-400',
  chipActive: 'bg-orange-500/80 border-orange-300 text-white shadow-[0_0_6px_rgba(249,115,22,0.18)]',
  actionBtn: 'bg-orange-500/90 hover:bg-orange-500 shadow-orange-500/10',
  hoverText: 'hover:text-orange-300',
  payBadge: 'bg-orange-500/10 border-orange-500/25 text-orange-300',
  panelBorder: 'border-orange-500/15',
  infoBadge: 'bg-orange-500/15 border-orange-500/30 text-orange-300',
  infoDot: 'bg-orange-300',
  statusIdle: 'text-orange-300 border-orange-500/40 bg-slate-950',
  periodNegotiable: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  reviewBtn: RATING_BADGE_VISIBLE,
  urgentBadge: 'bg-orange-400/90 text-white border-l border-b border-orange-200/80',
  addressBadge: SHARED_ADDRESS_BADGE,
};

export const ALBA_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-orange-300',
  user: 'text-orange-300',
  badge: 'bg-orange-500/10 border-orange-400/30',
};

export const ALBA_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(ALBA_HEADER_THEME);

export const ALBA_TITLE_BAR_ACCENT: TitleBarAccent = {
  bar: 'from-orange-950/85 via-slate-950 to-orange-950/85',
  glow: 'from-orange-300/0 via-orange-300/65 to-orange-300/0',
  ring: 'border-orange-400/35',
  text: 'from-orange-100 via-white to-orange-200',
  side: 'via-orange-300/40',
  dot: 'bg-orange-300',
};
