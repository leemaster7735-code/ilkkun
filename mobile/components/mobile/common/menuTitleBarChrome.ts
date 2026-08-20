/**
 * 메뉴 제목바 공통 레이아웃 — 플랫폼 크롬(구인 전용 테마와 분리).
 */
import type { MenuTitleBarAccent } from '../../../utils/pageTheme/pageThemeTypes';

export type { MenuTitleBarAccent };
export const MENU_TITLE_PANEL_CONTAINER_BG = 'bg-slate-900';

export const MENU_SUBTITLE_BAR_FRAME = 'rounded-md';

export const MENU_SUBTITLE_BAR_OUTER_PAD = 'box-border w-full max-w-none shrink-0';

/** 상세·매칭확인 제목바 슬롯 — 가로 풀폭(좌우 패딩 없음) */
export const MOBILE_DETAIL_TITLE_BAR_SLOT = MENU_SUBTITLE_BAR_OUTER_PAD;

export const MENU_TITLE_BAR_ROW = 'relative flex w-full min-w-0 items-stretch gap-1 px-1 py-1';

export const MENU_TITLE_CELL_MIN_H = 'min-h-[2.75rem]';

export const MENU_TITLE_TAB_BUTTON_BASE =
  `relative z-10 flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-sm border bg-transparent px-1 py-1.5 ${MENU_TITLE_CELL_MIN_H}`;

export const MENU_TITLE_TAB_TONE_ACTIVE =
  'flex-1 basis-0 border-yellow-400 text-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.18)]';

export const MENU_TITLE_TAB_TONE_INACTIVE =
  'flex-1 basis-0 border-white/35 text-white transition-colors duration-200 hover:border-white/50 hover:text-white/90';

export const MENU_TITLE_TAB_ACTIVE =
  `${MENU_TITLE_TAB_BUTTON_BASE} ${MENU_TITLE_TAB_TONE_ACTIVE}`;

export const MENU_TITLE_TAB_INACTIVE =
  `${MENU_TITLE_TAB_BUTTON_BASE} ${MENU_TITLE_TAB_TONE_INACTIVE}`;

export const MENU_TITLE_DETAIL_CELL =
  `relative z-10 flex min-w-0 flex-1 items-center justify-center rounded-sm border border-white/35 px-2 py-1.5 text-yellow-400 ${MENU_TITLE_CELL_MIN_H}`;

export const MENU_TITLE_LEAD_CELL =
  `relative z-10 flex shrink-0 flex-col items-center justify-center rounded-sm border border-white/35 bg-transparent px-1 py-1.5 ${MENU_TITLE_CELL_MIN_H} aspect-square w-[2.75rem]`;

export const MENU_TITLE_BACK_CELL = MENU_TITLE_LEAD_CELL;

export const MENU_TITLE_DETAIL_TEXT =
  'ilkkun-brand-gugi w-full min-w-0 whitespace-nowrap text-center text-[15px] font-bold leading-[1.35] text-yellow-400 sm:text-[16px]';

export const DEFAULT_MENU_TITLE_BAR_ACCENT: Required<MenuTitleBarAccent> = {
  activeBorder: 'border-yellow-400',
  activeText: 'text-yellow-400',
  detailText: 'text-yellow-400',
  leadIcon: 'text-yellow-400',
};

export function menuTitleDetailCellClass(accent: MenuTitleBarAccent = DEFAULT_MENU_TITLE_BAR_ACCENT): string {
  const text = accent.detailText || DEFAULT_MENU_TITLE_BAR_ACCENT.detailText;
  return `relative z-10 flex min-w-0 flex-1 items-center justify-center rounded-sm border border-white/35 px-2 py-1.5 ${text} ${MENU_TITLE_CELL_MIN_H}`;
}

export function menuTitleDetailTextClass(accent: MenuTitleBarAccent = DEFAULT_MENU_TITLE_BAR_ACCENT): string {
  const text = accent.detailText || DEFAULT_MENU_TITLE_BAR_ACCENT.detailText;
  return `ilkkun-brand-gugi w-full min-w-0 whitespace-nowrap text-center text-[15px] font-bold leading-[1.35] ${text} sm:text-[16px]`;
}
