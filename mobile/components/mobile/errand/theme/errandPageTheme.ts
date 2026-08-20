import {
  HEADER_BASE,
  RATING_BADGE_VISIBLE,
  SHARED_ADDRESS_BADGE,
  type HeaderThemeClasses,
  type PageAccent,
  menuTitleBarAccentFromHeader,
  type MenuTitleBarAccent,
} from '../../../../utils/pageTheme/pageThemeTypes';
import { MENU_SUBTITLE_BAR_OUTER_PAD } from '../../common/menuTitleBarChrome';

/** 심부름 탭 제목바·AI배차·목록·상세 본문 공통 가로 슬롯(풀폭) */
export const ERRAND_PAGE_CONTENT_SLOT = MENU_SUBTITLE_BAR_OUTER_PAD;

export const ERRAND_HEADER_CONTAINER = `bg-gradient-to-b from-amber-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;

export const ERRAND_PAGE_ACCENT: PageAccent = {
  borderSoft: 'border-amber-500/15',
  icon: 'text-amber-300',
  selectBorder: 'border-amber-500/15 focus:border-amber-400',
  chipActive: 'bg-amber-500/80 border-amber-300 text-white shadow-[0_0_6px_rgba(245,158,11,0.18)]',
  actionBtn: 'bg-amber-500/90 hover:bg-amber-500 shadow-amber-500/10',
  hoverText: 'hover:text-amber-300',
  payBadge: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
  panelBorder: 'border-amber-500/15',
  infoBadge: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
  infoDot: 'bg-amber-300',
  statusIdle: 'text-amber-300 border-amber-500/40 bg-slate-950',
  periodNegotiable: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  reviewBtn: RATING_BADGE_VISIBLE,
  urgentBadge: 'bg-amber-400/90 text-white border-l border-b border-amber-200/80',
  addressBadge: SHARED_ADDRESS_BADGE,
};

export const ERRAND_HEADER_THEME: HeaderThemeClasses = {
  title: 'text-amber-300',
  user: 'text-amber-300',
  badge: 'bg-amber-500/10 border-amber-400/30',
};

export const ERRAND_MENU_TITLE_BAR_ACCENT: MenuTitleBarAccent =
  menuTitleBarAccentFromHeader(ERRAND_HEADER_THEME);

/** 심부름 매칭내역·매칭신청확인 카드 외곽 */
export const ERRAND_MATCH_HISTORY_CARD_SHELL =
  'relative w-full max-w-full overflow-hidden rounded-2xl border border-amber-500/25 bg-slate-900/80 shadow-md ring-2 ring-inset ring-amber-500/30';
