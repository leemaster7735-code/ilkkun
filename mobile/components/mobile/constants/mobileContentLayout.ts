import type { CSSProperties } from 'react';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

/**
 * 모바일 본문·광고 공통 가로 — 로그인 화면만 제외하고 풀폭(w-full).
 * safe-area(노치)는 `MobileLayoutWrapper` 루트 padding 으로만 처리(이중 여백 방지).
 */
export const MOBILE_CONTENT_HORIZONTAL_PAD = 'w-full max-w-full min-w-0';

/** PageUnderNoticeAdStrip·채팅 페이지 컨테이너 — 동일 가로 셸 */
export const MOBILE_PAGE_BANNER_CONTENT_SHELL =
  `mx-auto w-full min-w-0 ${MOBILE_CONTENT_HORIZONTAL_PAD}`;

/** 페이지 배너 프레임 모서리 — 채팅 탭 컨테이너와 동일 */
export const MOBILE_PAGE_BANNER_FRAME_RADIUS = 'rounded-md';

/** 풀스크린 등록·수정 모달 내부 셸 */
export const MOBILE_REGISTER_MODAL_SHELL_CLASS =
    'relative flex h-full min-h-0 w-full min-w-0 max-h-full max-w-full flex-col overflow-hidden bg-slate-900';

/**
 * 하단 safe-area — `MobileLayoutWrapper` 루트 padding 이 담당.
 * 고정 도크·액션바는 콘텐츠 inset 만 사용(env 중복 금지).
 */
export const MOBILE_BOTTOM_DOCK_INSET_CLASS = 'pb-3';

/** 전역 하단 액션 도크 — 상세·매칭·진행 공통(가로 풀, 하단 밀착). APK WebView 는 backdrop-filter 금지 */
export const MOBILE_GLOBAL_BOTTOM_ACTION_DOCK_CLASS =
  `relative z-20 mt-auto flex w-full max-w-full min-w-0 shrink-0 flex-col gap-1.5 border-t border-white/25 bg-slate-950/92 px-2 pt-2 ${MOBILE_BOTTOM_DOCK_INSET_CLASS} shadow-[0_-10px_28px_-18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]`;

/** 구인·구직·일당·아르바이트 매칭 상세 — 접기 핸들(풀폭) */
export const MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS =
  `relative flex w-full max-w-full min-w-0 shrink-0 flex-col items-center rounded-none border-0 border-t border-white/20 bg-transparent py-1 shadow-none active:bg-white/[0.04]`;

/** 매칭·진행 하단 펼침 패널(버튼 그리드 래퍼) */
export const MOBILE_MATCH_PROGRESS_FOOTER_PANEL_CLASS =
  `w-full max-w-full min-w-0 bg-transparent px-0 pt-1 ${MOBILE_BOTTOM_DOCK_INSET_CLASS}`;

/** 하단 버튼 그리드 — 빈칸 없이 가로 풀 */
export const MOBILE_BOTTOM_ACTION_GRID = 'grid w-full min-w-0 max-w-full gap-1.5';

const MOBILE_GLASS_BTN_CORE =
  'relative flex h-12 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-xl border px-1.5 text-[12px] font-bold tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-14px_rgba(0,0,0,0.65)] transition-[transform,background-color,border-color] active:scale-[0.99]';

const MOBILE_GLASS_BTN_COL_CORE =
  'group relative flex h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl border px-1 text-[10px] font-black tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-14px_rgba(0,0,0,0.65)] transition-[transform,background-color,border-color] active:scale-[0.99]';

/** 투명 글래스 버튼 — 상세·매칭 하단 공통 */
export const MOBILE_GLASS_BTN = `${MOBILE_GLASS_BTN_CORE} border-white/32 bg-[linear-gradient(180deg,rgba(255,255,255,0.12)_0%,rgba(15,23,42,0.92)_100%)] text-white/92`;

/** 아이콘+라벨 세로형 글래스 */
export const MOBILE_GLASS_BTN_COL = `${MOBILE_GLASS_BTN_COL_CORE} border-white/32 bg-[linear-gradient(180deg,rgba(255,255,255,0.12)_0%,rgba(15,23,42,0.92)_100%)] text-white/90`;

/** 색 토큰만 덧씌울 때 — 기본 테두리색 없음 */
export const MOBILE_GLASS_BTN_COL_BASE = `${MOBILE_GLASS_BTN_COL_CORE} bg-[linear-gradient(180deg,rgba(255,255,255,0.1)_0%,rgba(15,23,42,0.92)_100%)] text-white/90`;

export const MOBILE_GLASS_BTN_EMERALD = `${MOBILE_GLASS_BTN_CORE} border-emerald-300/45 bg-[linear-gradient(180deg,rgba(52,211,153,0.22)_0%,rgba(6,78,59,0.88)_100%)] text-emerald-50`;
export const MOBILE_GLASS_BTN_AMBER = `${MOBILE_GLASS_BTN_CORE} border-amber-300/50 bg-[linear-gradient(180deg,rgba(251,191,36,0.24)_0%,rgba(120,53,15,0.9)_100%)] text-amber-50`;
export const MOBILE_GLASS_BTN_SKY = `${MOBILE_GLASS_BTN_CORE} border-sky-300/45 bg-[linear-gradient(180deg,rgba(56,189,248,0.22)_0%,rgba(12,74,110,0.88)_100%)] text-sky-50`;
export const MOBILE_GLASS_BTN_ROSE = `${MOBILE_GLASS_BTN_CORE} border-rose-300/45 bg-[linear-gradient(180deg,rgba(251,113,133,0.22)_0%,rgba(127,29,29,0.88)_100%)] text-rose-50`;
export const MOBILE_GLASS_BTN_ROSE_COL = `${MOBILE_GLASS_BTN_COL_CORE} border-rose-300/45 bg-[linear-gradient(180deg,rgba(251,113,133,0.22)_0%,rgba(127,29,29,0.88)_100%)] text-rose-50`;
export const MOBILE_GLASS_BTN_VIOLET = `${MOBILE_GLASS_BTN_CORE} border-violet-300/45 bg-[linear-gradient(180deg,rgba(167,139,250,0.24)_0%,rgba(76,29,149,0.9)_100%)] text-violet-50`;
export const MOBILE_GLASS_BTN_CYAN = `${MOBILE_GLASS_BTN_CORE} border-cyan-300/50 bg-[linear-gradient(180deg,rgba(34,211,238,0.24)_0%,rgba(8,51,68,0.9)_100%)] text-cyan-50`;
export const MOBILE_GLASS_BTN_DISABLED = `${MOBILE_GLASS_BTN_CORE} cursor-not-allowed border-white/12 bg-white/[0.02] text-white/32 shadow-none`;

/** 매칭·진행 하단 단일/2열 버튼 — 가로 풀 (전 메뉴 공용) */
export const MOBILE_BOTTOM_ACTION_BTN = MOBILE_GLASS_BTN;

/** 등록·수정 모달 — 스크롤 본문 아래 고정 닫기·등록 바 (불투명, 블러 없음) */
export const MOBILE_REGISTER_FORM_FOOTER_DOCK_CLASS =
    `relative z-20 mt-auto flex w-full max-w-full min-w-0 shrink-0 flex-col gap-2 border-t border-white/22 bg-[#070b12] px-3 pt-2.5 ${MOBILE_BOTTOM_DOCK_INSET_CLASS} shadow-[0_-20px_56px_-16px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)]`;

/** 등록 하단 CTA — 빈칸 없이 가로 풀(2열 동등 폭) */
export const MOBILE_REGISTER_FOOTER_BTN_ROW =
  'relative grid w-full min-w-0 grid-cols-2 items-stretch gap-2';

export function mobileRegisterSubmitBtnClass(
  accent: 'cyan' | 'violet' | 'amber',
  canSubmit: boolean,
): string {
  if (!canSubmit) return MOBILE_GLASS_BTN_DISABLED;
  if (accent === 'violet') return MOBILE_GLASS_BTN_VIOLET;
  if (accent === 'amber') return MOBILE_GLASS_BTN_AMBER;
  return MOBILE_GLASS_BTN_CYAN;
}

/** 상점·경매·임대 등 바텀시트형 모달 셸 */
export const MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS =
    'flex max-h-[92vh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-[4px] border-white bg-[#0b1220] shadow-2xl sm:rounded-2xl';

/**
 * 홈 상·하단 광고 프레임 — **1200×600 (2:1)**. 업로드 규격: `constants/bannerDisplaySpec.ts`
 */
export const MOBILE_HOME_AD_FRAME_CLASS =
    'relative mx-auto block w-full max-w-full aspect-[2/1] overflow-hidden rounded-lg shadow-xl ring-1 ring-white/[0.06]';

export const MOBILE_HOME_AD_FRAME_STYLE: CSSProperties = {
    aspectRatio: '2 / 1',
};

export const MOBILE_HOME_BODY_CLASS = 'ilkkun-home-body';
export const MOBILE_HOME_MENU_AREA_CLASS = 'ilkkun-home-menu-area';

export const MOBILE_HOME_BODY_STYLE: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0%',
    minHeight: 0,
    overflow: 'hidden',
    /** 상·하단 광고 프레임 바깥 여백을 대칭으로 — 미세한 높이 체감 차이 방지 */
    paddingTop: 8,
    /** 웹: safe-area 포함 / APK: 루트 래퍼가 안전영역 담당 → 8px만 */
    paddingBottom: safeCapacitorIsNativeAppShell()
      ? 8
      : 'calc(8px + env(safe-area-inset-bottom, 0px))',
};

export const MOBILE_HOME_MENU_AREA_STYLE: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0%',
    minHeight: 0,
    justifyContent: 'space-evenly',
};
