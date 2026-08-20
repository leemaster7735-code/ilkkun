import { HEADER_BASE, type HeaderThemeClasses, menuTitleBarAccentFromHeader, type MenuTitleBarAccent } from '../../../../utils/pageTheme/pageThemeTypes';

export const STORE_HEADER_CONTAINER =
  `bg-gradient-to-b from-emerald-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const STORE_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-emerald-300',
  user: 'text-emerald-300',
  badge: 'bg-emerald-500/10 border-emerald-400/30',
};

export const STORE_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(STORE_HEADER_THEME);
