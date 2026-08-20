import { isErrandCategoryRow } from '../services/repositories/errandRepo';
import { isMatchHistoryPageTitle } from '../components/mobile/constants/matchHistoryPageTitle';
import { isClosureAuctionSubPageTitle } from './closureAuctionPage';
import {
  getRecruitHeaderContainerClasses,
  getRecruitPageAccentClasses,
} from './pageTheme/resolveRecruitPageTheme';
import { GUJIK_PAGE_ACCENT } from './pageTheme/gujikPageTheme';
import {
  HEADER_BASE,
  RATING_BADGE_VISIBLE,
  SHARED_ADDRESS_BADGE,
  type PageAccent,
} from './pageTheme/pageThemeTypes';

export type { PageAccent } from './pageTheme/pageThemeTypes';

export function getHeaderContainerClasses(pageTitle: string): string {
  const recruit = getRecruitHeaderContainerClasses(pageTitle);
  if (recruit) return recruit;
  if (isErrandCategoryRow({ category: pageTitle }))
    return `bg-gradient-to-b from-amber-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (isMatchHistoryPageTitle(pageTitle))
    return `bg-gradient-to-b from-teal-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (pageTitle === '부동산' || pageTitle === '매장 양도양수')
    return `bg-gradient-to-b from-violet-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (isClosureAuctionSubPageTitle(pageTitle))
    return `bg-gradient-to-b from-rose-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (pageTitle === '상점임대' || pageTitle === '점포임대' || pageTitle === '상가임대')
    return `bg-gradient-to-b from-amber-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (pageTitle === '커뮤니티')
    return `bg-gradient-to-b from-fuchsia-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  if (pageTitle === '공지사항')
    return `bg-gradient-to-b from-amber-950/80 via-slate-950/90 to-slate-950/95 ${HEADER_BASE}`;
  return `bg-gradient-to-b from-slate-900/90 via-slate-950/95 to-[#020617] ${HEADER_BASE}`;
}

export function getPageAccentClasses(pageTitle: string): PageAccent {
  const recruit = getRecruitPageAccentClasses(pageTitle);
  if (recruit) return recruit;
  if (isMatchHistoryPageTitle(pageTitle))
    return {
      borderSoft: 'border-teal-500/15',
      icon: 'text-teal-300',
      selectBorder: 'border-teal-500/15 focus:border-teal-400',
      chipActive: 'bg-teal-500/80 border-teal-300 text-white shadow-[0_0_6px_rgba(20,184,166,0.18)]',
      actionBtn: 'bg-teal-500/90 hover:bg-teal-500 shadow-teal-500/10',
      hoverText: 'hover:text-teal-300',
      payBadge: 'bg-teal-500/10 border-teal-500/25 text-teal-300',
      panelBorder: 'border-teal-500/15',
      infoBadge: 'bg-teal-500/15 border-teal-500/30 text-teal-300',
      infoDot: 'bg-teal-300',
      statusIdle: 'text-teal-300 border-teal-500/40 bg-slate-950',
      periodNegotiable: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
      reviewBtn: RATING_BADGE_VISIBLE,
      urgentBadge: 'bg-teal-400/90 text-white border-l border-b border-teal-200/80',
      addressBadge: SHARED_ADDRESS_BADGE,
    };
  if (isErrandCategoryRow({ category: pageTitle }))
    return {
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
  return GUJIK_PAGE_ACCENT;
}

/** 부동산·양도양수·임대 페이지 */
export function isStoreLikeMode(title: string): boolean {
  return (
    title === '부동산' ||
    title === '매장 양도양수' ||
    title === '상점임대' ||
    title === '점포임대' ||
    title === '상가임대'
  );
}

/** 커스텀 등록폼을 사용하는 페이지(부동산·임대·경매·커뮤니티) */
export function isSpecialPageForCustomForm(title: string): boolean {
  return (
    ['부동산', '매장 양도양수', '상점임대', '점포임대', '상가임대', '커뮤니티'].includes(title) ||
    isClosureAuctionSubPageTitle(title)
  );
}
