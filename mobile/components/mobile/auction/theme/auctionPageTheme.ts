import { HEADER_BASE, type HeaderThemeClasses, menuTitleBarAccentFromHeader, type MenuTitleBarAccent } from '../../../../utils/pageTheme/pageThemeTypes';

export const AUCTION_HEADER_CONTAINER =
  `bg-gradient-to-b from-orange-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const AUCTION_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-orange-300',
  user: 'text-orange-300',
  badge: 'bg-orange-500/10 border-orange-400/30',
};

export const AUCTION_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(AUCTION_HEADER_THEME);
