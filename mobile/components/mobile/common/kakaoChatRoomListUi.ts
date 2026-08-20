import { MOBILE_PAGE_BANNER_CONTENT_SHELL, MOBILE_PAGE_BANNER_FRAME_RADIUS } from '../constants/mobileContentLayout';
/** @deprecated 목록 단독 배경 — {@link MOBILE_CHAT_PAGE_BG} 사용 */
export const KAKAO_CHAT_LIST_BG = 'bg-[#1a1c1e]';

/**
 * 모바일 채팅 페이지 전체 배경 — 미래형 딥 네이비.
 * TradeChatView·메뉴 *ChatTab 목록 공통.
 */
export const MOBILE_CHAT_PAGE_BG = 'relative bg-[#080b10] text-slate-100';

/** 페이지 배경 위 은은한 시안·인디고 앰비언트 글로우 */
export const MOBILE_CHAT_PAGE_AMBIENT =
  'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_-15%,rgba(34,211,238,0.14),transparent_55%),radial-gradient(ellipse_55%_45%_at_100%_85%,rgba(99,102,241,0.1),transparent_50%),radial-gradient(ellipse_40%_35%_at_0%_70%,rgba(14,165,233,0.06),transparent_45%)]';

/** 전역 「운영채팅」 페이지(TradeChatView) — 메뉴 매칭 채팅과 동일 프리미엄 톤 */
export const TRADE_CHAT_PAGE_BG = MOBILE_CHAT_PAGE_BG;

export const TRADE_CHAT_TOPBAR_SHELL =
  'z-[60] shrink-0 border-b border-cyan-500/10 bg-[#080b10]/92 backdrop-blur-xl';
export const TRADE_CHAT_TOPBAR_HEADER = 'bg-transparent';
/** 색상·자간만 — 로그인명 크기/두께는 MobileAppTopBar 에서 고정 */
export const TRADE_CHAT_TOPBAR_USER = 'tracking-wide text-cyan-300/95';
export const TRADE_CHAT_TOPBAR_MENU_BTN =
  'shrink-0 rounded-full p-2 text-cyan-200/70 transition-colors hover:bg-cyan-500/10 hover:text-cyan-100';
export const TRADE_CHAT_TOPBAR_LOGO_FOCUS = 'focus-visible:ring-cyan-400/45';

export const TRADE_CHAT_ROOM_HEADER_BG =
  'border-b border-cyan-500/10 bg-[#080b10]/92 backdrop-blur-xl';

/** 채팅 탭 — 배너광고 스트립과 동일 가로 셸 */
export const TRADE_CHAT_PAGE_CONTENT_SHELL = MOBILE_PAGE_BANNER_CONTENT_SHELL;

/** 채팅 탭 제목·검색·목록 — 배너 프레임과 동일 모서리(rounded-md) */
export const TRADE_CHAT_TITLE_BAR =
  `relative flex w-full min-h-[2.75rem] items-center justify-center gap-2 overflow-hidden ${MOBILE_PAGE_BANNER_FRAME_RADIUS} border border-cyan-400/22 bg-gradient-to-r from-cyan-500/[0.1] via-white/[0.04] to-indigo-500/[0.1] px-3 py-2 shadow-[0_4px_28px_rgba(34,211,238,0.1),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-md`;

export const TRADE_CHAT_SEARCH_INPUT =
  `w-full ${MOBILE_PAGE_BANNER_FRAME_RADIUS} border border-cyan-500/18 bg-white/[0.05] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none backdrop-blur-sm transition-all focus:border-cyan-400/45 focus:bg-white/[0.08] focus:ring-2 focus:ring-cyan-400/18`;

export const TRADE_CHAT_ROOM_CARD =
  `group mb-3 flex w-full items-center gap-3.5 ${MOBILE_PAGE_BANNER_FRAME_RADIUS} border border-cyan-500/15 bg-white/[0.04] px-4 py-3.5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.07)] backdrop-blur-md transition-all active:scale-[0.99] active:bg-white/[0.07] hover:border-cyan-400/28`;

/** 프리미엄 채팅방 목록 카드 */
export const PREMIUM_CHAT_ROOM_CARD =
  'group mb-3 flex w-full items-center gap-3.5 rounded-2xl border border-cyan-500/15 bg-white/[0.04] px-4 py-3.5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.07)] backdrop-blur-md transition-all active:scale-[0.99] active:bg-white/[0.07] hover:border-cyan-400/28';

export const PREMIUM_CHAT_AVATAR_SHELL =
  'relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[18px] border border-cyan-400/22 bg-gradient-to-br from-slate-800/90 to-slate-950/95 shadow-[0_0_22px_rgba(34,211,238,0.14)]';

export const PREMIUM_CHAT_SEARCH_INPUT =
  'w-full rounded-2xl border border-cyan-500/18 bg-white/[0.05] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none backdrop-blur-sm transition-all focus:border-cyan-400/45 focus:bg-white/[0.08] focus:ring-2 focus:ring-cyan-400/18';

export const PREMIUM_CHAT_TITLE_BAR =
  'relative flex w-full min-h-[2.75rem] items-center justify-center gap-2 overflow-hidden rounded-2xl border border-cyan-400/22 bg-gradient-to-r from-cyan-500/[0.1] via-white/[0.04] to-indigo-500/[0.1] px-3 py-2 shadow-[0_4px_28px_rgba(34,211,238,0.1),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-md';

export const PREMIUM_CHAT_CATEGORY_CHIP =
  'mr-1.5 rounded-md border border-cyan-500/15 bg-cyan-500/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-cyan-200/80';

export const PREMIUM_CHAT_EMPTY_ICON = 'text-cyan-400/35';
export const PREMIUM_CHAT_EMPTY_TITLE = 'text-sm font-medium text-slate-300';
export const PREMIUM_CHAT_EMPTY_SUB = 'mt-2 text-xs text-slate-500';

/** @deprecated {@link MOBILE_CHAT_PAGE_BG} 와 동일 */
export const KAKAO_CHAT_LIST_PAGE_BG = `${MOBILE_CHAT_PAGE_BG} text-slate-100`;

export function formatKakaoChatRelativeTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  if (diff < 60_000) return '방금';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}분 전`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}시간 전`;
  const day = Math.floor(diff / 86_400_000);
  if (day < 7) return `${day}일 전`;
  return new Date(t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
}

export function peerLabelForTradeRoom(
  meta: { buyerUserId?: string; buyerDisplayName?: string; sellerDisplayName?: string },
  viewerUserId: string,
): string {
  const uid = String(viewerUserId || '').trim();
  const isBuyer = String(meta.buyerUserId || '') === uid;
  return isBuyer
    ? String(meta.sellerDisplayName || '').trim() || '등록자'
    : String(meta.buyerDisplayName || '').trim() || '신청자';
}
