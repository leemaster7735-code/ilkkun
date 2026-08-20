/**
 * 구인·구직·일당·아르바이트 — Tailwind 테마 라우팅 (메뉴별 독립 모듈).
 */
import {
  ALBA_HEADER_CONTAINER,
  ALBA_HEADER_THEME,
  ALBA_PAGE_ACCENT,
  ALBA_TITLE_BAR_ACCENT,
} from './albaPageTheme';
import {
  DAILY_HEADER_CONTAINER,
  DAILY_HEADER_THEME,
  DAILY_PAGE_ACCENT,
  DAILY_TITLE_BAR_ACCENT,
} from './dailyPageTheme';
import {
  GUIN_HEADER_CONTAINER,
  GUIN_HEADER_THEME,
  GUIN_PAGE_ACCENT,
  GUIN_TITLE_BAR_ACCENT,
} from './guinPageTheme';
import {
  GUJIK_HEADER_CONTAINER,
  GUJIK_HEADER_THEME,
  GUJIK_PAGE_ACCENT,
  GUJIK_TITLE_BAR_ACCENT,
} from './gujikPageTheme';
import type {
  HeaderThemeClasses,
  PageAccent,
  RecruitMenuPage,
  TitleBarAccent,
} from './pageThemeTypes';

type RecruitThemeBundle = {
  headerContainer: string;
  pageAccent: PageAccent;
  headerTheme: HeaderThemeClasses;
  titleBarAccent: TitleBarAccent;
  titleBarMatch: (normalizedTitle: string) => boolean;
};

const GUIN_THEME: RecruitThemeBundle = {
  headerContainer: GUIN_HEADER_CONTAINER,
  pageAccent: GUIN_PAGE_ACCENT,
  headerTheme: GUIN_HEADER_THEME,
  titleBarAccent: GUIN_TITLE_BAR_ACCENT,
  titleBarMatch: (t) => t.includes('구인'),
};

const GUJIK_THEME: RecruitThemeBundle = {
  headerContainer: GUJIK_HEADER_CONTAINER,
  pageAccent: GUJIK_PAGE_ACCENT,
  headerTheme: GUJIK_HEADER_THEME,
  titleBarAccent: GUJIK_TITLE_BAR_ACCENT,
  titleBarMatch: (t) => t.includes('구직'),
};

const DAILY_THEME: RecruitThemeBundle = {
  headerContainer: DAILY_HEADER_CONTAINER,
  pageAccent: DAILY_PAGE_ACCENT,
  headerTheme: DAILY_HEADER_THEME,
  titleBarAccent: DAILY_TITLE_BAR_ACCENT,
  titleBarMatch: (t) => t.includes('일당'),
};

const ALBA_THEME: RecruitThemeBundle = {
  headerContainer: ALBA_HEADER_CONTAINER,
  pageAccent: ALBA_PAGE_ACCENT,
  headerTheme: ALBA_HEADER_THEME,
  titleBarAccent: ALBA_TITLE_BAR_ACCENT,
  titleBarMatch: (t) => t.includes('아르바이트'),
};

const THEMES_BY_PAGE: Record<RecruitMenuPage, RecruitThemeBundle> = {
  구인: GUIN_THEME,
  구직: GUJIK_THEME,
  일당: DAILY_THEME,
  아르바이트: ALBA_THEME,
};

/** 제목바·상세 변형('구인상세' 등)용 */
const TITLE_BAR_THEME_ORDER: RecruitThemeBundle[] = [
  GUIN_THEME,
  GUJIK_THEME,
  DAILY_THEME,
  ALBA_THEME,
];

function isRecruitMenuPage(pageTitle: string): pageTitle is RecruitMenuPage {
  return pageTitle === '구인' || pageTitle === '구직' || pageTitle === '일당' || pageTitle === '아르바이트';
}

export function resolveRecruitPageTheme(pageTitle: string): RecruitThemeBundle | null {
  if (!isRecruitMenuPage(pageTitle)) return null;
  return THEMES_BY_PAGE[pageTitle];
}

export function getRecruitHeaderContainerClasses(pageTitle: string): string | null {
  return resolveRecruitPageTheme(pageTitle)?.headerContainer ?? null;
}

export function getRecruitPageAccentClasses(pageTitle: string): PageAccent | null {
  return resolveRecruitPageTheme(pageTitle)?.pageAccent ?? null;
}

export function getRecruitHeaderThemeClasses(pageTitle: string): HeaderThemeClasses | null {
  return resolveRecruitPageTheme(pageTitle)?.headerTheme ?? null;
}

/** MobilePageTitleBar — 공백 제거된 제목으로 메뉴 색상 매칭 */
export function pickRecruitTitleBarAccent(normalizedTitle: string): TitleBarAccent | null {
  for (const theme of TITLE_BAR_THEME_ORDER) {
    if (theme.titleBarMatch(normalizedTitle)) return theme.titleBarAccent;
  }
  return null;
}
