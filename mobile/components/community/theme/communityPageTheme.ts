import {
  HEADER_BASE,
  type HeaderThemeClasses,
  type MenuTitleBarAccent,
} from '../../../utils/pageTheme/pageThemeTypes';

export const COMMUNITY_HEADER_CONTAINER =
  `bg-gradient-to-b from-violet-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const COMMUNITY_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-violet-300',
  user: 'text-violet-300',
  badge: 'bg-violet-500/10 border-violet-400/30',
};

export const COMMUNITY_TITLE_BAR_ACCENT: MenuTitleBarAccent = {
  activeBorder: 'border-violet-400',
  activeText: 'text-violet-400',
  detailText: 'text-violet-400',
  leadIcon: 'text-violet-400',
};
