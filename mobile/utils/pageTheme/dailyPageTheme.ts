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

export const DAILY_HEADER_CONTAINER = `bg-gradient-to-b from-emerald-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const DAILY_PAGE_ACCENT: PageAccent = {
  borderSoft: 'border-emerald-500/15',
  icon: 'text-emerald-300',
  selectBorder: 'border-emerald-500/15 focus:border-emerald-400',
  chipActive: 'bg-emerald-500/80 border-emerald-300 text-white shadow-[0_0_6px_rgba(16,185,129,0.18)]',
  actionBtn: 'bg-emerald-500/90 hover:bg-emerald-500 shadow-emerald-500/10',
  hoverText: 'hover:text-emerald-300',
  payBadge: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
  panelBorder: 'border-emerald-500/15',
  infoBadge: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
  infoDot: 'bg-emerald-300',
  statusIdle: 'text-emerald-300 border-emerald-500/40 bg-slate-950',
  periodNegotiable: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  reviewBtn: RATING_BADGE_VISIBLE,
  urgentBadge: 'bg-emerald-400/90 text-white border-l border-b border-emerald-200/80',
  addressBadge: SHARED_ADDRESS_BADGE,
};

export const DAILY_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-emerald-300',
  user: 'text-emerald-300',
  badge: 'bg-emerald-500/10 border-emerald-400/30',
};

export const DAILY_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(DAILY_HEADER_THEME);

export const DAILY_TITLE_BAR_ACCENT: TitleBarAccent = {
  bar: 'from-emerald-950/85 via-slate-950 to-emerald-950/85',
  glow: 'from-emerald-300/0 via-emerald-300/65 to-emerald-300/0',
  ring: 'border-emerald-400/35',
  text: 'from-emerald-100 via-white to-emerald-200',
  side: 'via-emerald-300/40',
  dot: 'bg-emerald-300',
};
