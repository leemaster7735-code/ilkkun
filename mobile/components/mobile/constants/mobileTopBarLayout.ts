import { HEADER_BASE } from '../../../utils/pageTheme/pageThemeTypes';

/** 플랫폼 상단바 셸 — 메뉴 테마와 분리 */
export const MOBILE_PLATFORM_HEADER_CONTAINER =
  `bg-gradient-to-b from-slate-950/85 via-slate-950/92 to-slate-950/98 ${HEADER_BASE}`;

export const MOBILE_PLATFORM_HEADER_USER_CLASS = 'text-yellow-300';

/**
 * 우측 상단 로그인명 — 모든 메뉴·상세 페이지 동일 크기.
 * userClassName 은 색상만 넘기고, 크기·두께는 여기서 고정.
 */
export const MOBILE_APP_TOPBAR_LOGIN_NAME_CLASS =
  'max-w-[100px] truncate text-[11px] font-medium leading-tight sm:max-w-[130px]';

/** 앱 상단바 1행 — 로고·워드마크 높이 기준 (햄버거 메뉴·대시보드 타일 공통) */
export const MOBILE_APP_TOPBAR_HEADER_ROW =
  'flex min-h-[4.5rem] w-full shrink-0 items-center justify-between gap-2 px-2 pb-2.5 pt-2 backdrop-blur-md';

export const MOBILE_APP_TOPBAR_HEADER_DEFAULT_BG =
  'bg-slate-900/88';

/** 로켓(2.75rem) + 일꾼 워드마크 정렬 */
export const MOBILE_APP_TOPBAR_BRAND_CLUSTER =
  'flex min-h-[2.75rem] min-w-0 flex-1 items-center gap-2';

export const MOBILE_APP_TOPBAR_SHELL_CLASS = `z-[60] shrink-0 ${MOBILE_PLATFORM_HEADER_CONTAINER}`;

export const MOBILE_APP_TOPBAR_MENU_BTN_CLASS =
  'shrink-0 rounded-full p-2 text-white/50 transition-colors hover:bg-white/10 hover:text-white/80';

export const MOBILE_APP_TOPBAR_MENU_ICON_SIZE = 17;

/** 메뉴 페이지 MobileAppTopBar 기본값 — 플랫폼 공통 상단바 */
export const MOBILE_MENU_TOPBAR_PROPS = {
  className: MOBILE_APP_TOPBAR_SHELL_CLASS,
  userClassName: MOBILE_PLATFORM_HEADER_USER_CLASS,
  menuButtonClassName: MOBILE_APP_TOPBAR_MENU_BTN_CLASS,
  menuIconSize: MOBILE_APP_TOPBAR_MENU_ICON_SIZE,
  hidePageTitleBar: true as const,
};
