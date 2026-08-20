import {
  MOBILE_BOTTOM_DOCK_INSET_CLASS,
  MOBILE_CONTENT_HORIZONTAL_PAD,
  MOBILE_GLOBAL_BOTTOM_ACTION_DOCK_CLASS,
} from '../constants/mobileContentLayout';

/** 목록 카드 기본 테두리 — 어두운 배경에서 한 단계 더 선명 */
export const MOBILE_LISTING_CARD_BORDER_DEFAULT =
  'border-[3px] border-white/60 shadow-xl';

/** 매칭·진행 1건 이상 — 정적 노랑 테두리(반짝 없음, 글자만 pulse) */
export const MOBILE_LISTING_CARD_BORDER_MATCHING =
  'border-[3px] border-amber-300 shadow-xl shadow-[0_0_12px_rgba(245,158,11,0.12)]';

/** 대기중 — 정적 흰색 테두리(반짝 없음, 글자만 pulse) */
export const MOBILE_LISTING_CARD_BORDER_WAITING =
  'border-[3px] border-white/60 shadow-xl';

export function resolveMobileListingCardBorderClass(opts?: {
  isMatching?: boolean;
  isWaiting?: boolean;
  highlightProgress?: boolean;
}): string {
  const o = opts ?? {};
  if (o.isMatching || o.highlightProgress) return MOBILE_LISTING_CARD_BORDER_MATCHING;
  if (o.isWaiting) return MOBILE_LISTING_CARD_BORDER_WAITING;
  return MOBILE_LISTING_CARD_BORDER_DEFAULT;
}

const MOBILE_LISTING_CARD_SHELL_BASE =
  'relative w-full max-w-full min-w-0 overflow-hidden rounded-[1.5rem] bg-slate-900';

/** 셸 본문만 — 테두리는 resolveMobileListingCardBorderClass 로 별도 적용 */
export const MOBILE_LISTING_CARD_SHELL_BODY = MOBILE_LISTING_CARD_SHELL_BASE;

/** 모바일 전역 컨테이너박스 — 구인 목록과 동일 */
export const MOBILE_GLOBAL_CONTAINER_BOX_CLASS = `${MOBILE_LISTING_CARD_SHELL_BASE} ${MOBILE_LISTING_CARD_BORDER_DEFAULT}`;

/** @deprecated MOBILE_GLOBAL_CONTAINER_BOX_CLASS 와 동일 */
export const MOBILE_LISTING_CARD_SHELL = MOBILE_GLOBAL_CONTAINER_BOX_CLASS;

/** 부동산·점포임대 목록·상세 카드 — 전역 컨테이너박스와 동일 곡률 */
export const STORE_LISTING_CARD_SHELL = MOBILE_LISTING_CARD_SHELL_BASE;

export const STORE_LISTING_CARD_BODY = 'relative w-full min-w-0 max-w-full p-3';

export const MOBILE_LISTING_CARD_BODY = 'relative p-4';

/** 일당 목록과 동일 — 카드 사이 간격 */
export const MOBILE_LISTING_LIST_SCROLL =
  'flex-1 overflow-y-auto w-full min-w-0 max-w-full pb-3 pt-0 scrollbar-hide';

/** 7개 거래·구인 메뉴 목록 — 카드 사이 균일 간격 */
export const MOBILE_LISTING_LIST_STACK = 'space-y-3 pb-20 w-full min-w-0 max-w-full';

/** 목록 상단 공지 — 카드와 맞춘 곡률·테두리 */
export const MOBILE_PAGE_NOTICE_SHELL_CLASS =
  'overflow-hidden rounded-xl border border-amber-500/35 bg-slate-900/90 shadow-md';

/** 목록 탭 패널 — 필터·목록 통합 스크롤, 상단 여백 없음 */
export const MOBILE_LIST_PAGE_TAB_PANEL = 'flex min-h-0 flex-1 flex-col pb-24 pt-0';

/** 주소 필터 바 래퍼 — 풀폭, 외곽 컨테이너 박스 없음 */
export const MOBILE_LIST_PAGE_FILTER_WRAP =
  'mb-0 shrink-0 w-full max-w-full';

/** 주소 필터만 있는 거래 메뉴(부동산·상품판매) */
export const MOBILE_LIST_PAGE_ADDRESS_ONLY_FILTER_WRAP =
  'mb-0 shrink-0 w-full max-w-full';

/** @deprecated 주소 셀렉트는 자체 border — 그룹 셸 미사용 */
export const MOBILE_LIST_PAGE_ADDRESS_FILTER_SHELL = '';

/** 주소 필터 블록 — 첫 카드와 동일 간격(space-y-3 = 12px) */
export const MOBILE_LIST_PAGE_ADDRESS_SECTION_WRAP = 'mb-3 w-full max-w-full';

/** @deprecated 목록 필터는 외곽 컨테이너 박스 없음 — 회원유형 그리드만 유지 */
export const MOBILE_LIST_PAGE_MEMBER_SCOPE_SHELL = '';

/** 주소 필터 바 내부 — 주소·회원유형 셸은 풀폭, 분야칩만 px-3 래퍼 사용 */
export const MOBILE_LIST_PAGE_FILTER_INNER = 'w-full max-w-full space-y-2 pt-2 pb-1';

/** 필터 직후 목록 영역 — GuinPage 와 동일 래퍼 */
export const MOBILE_LIST_PAGE_LIST_AREA = 'w-full min-w-0 max-w-full';

/** 거래 메뉴 상세 — 앱 셸 안 전체 화면 (fixed 뷰포트 이탈 방지) */
export const MOBILE_TRADE_DETAIL_OVERLAY_CLASS =
  'absolute inset-0 z-30 flex min-h-0 flex-col overflow-hidden bg-[#030712]';

/** 상세 본문 스크롤 — 하단 고정 액션바가 있을 때 (safe-area는 도크가 담당) */
export const MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS = `recruit-detail-scroll-pane min-h-0 flex-1 overflow-y-auto overscroll-y-none touch-pan-y [-webkit-overflow-scrolling:touch] pt-2 ${MOBILE_CONTENT_HORIZONTAL_PAD} pb-4`;

/** 상세 본문 스크롤 — 액션바 없을 때 */
export const MOBILE_TRADE_DETAIL_SCROLL_CLASS = `recruit-detail-scroll-pane min-h-0 flex-1 overflow-y-auto overscroll-y-none touch-pan-y [-webkit-overflow-scrolling:touch] pt-2 ${MOBILE_CONTENT_HORIZONTAL_PAD} ${MOBILE_BOTTOM_DOCK_INSET_CLASS}`;

/** 전 메뉴 상세 — 하단 닫기·삭제·수정 고정 도크 */
export const MOBILE_LISTING_DETAIL_FOOTER_DOCK_CLASS = MOBILE_GLOBAL_BOTTOM_ACTION_DOCK_CLASS;

/** 상세 하단 버튼 그리드 — embedded 도크 안에서 가로 풀 */
export const MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL =
  'w-full max-w-full min-w-0';

/** 상세 카드 셸 — 구인 상세 border-white/40 보다 한 단계 밝게 */
export const MOBILE_TRADE_DETAIL_CARD_SHELL_CLASS =
  'relative mx-auto w-full max-w-full min-w-0 rounded-[1.5rem] border-[3px] border-white/50 bg-slate-900 shadow-xl';

export const MOBILE_TRADE_DETAIL_CARD_INNER_CLASS = 'relative z-10 p-3 pt-3';

export const MOBILE_TRADE_DETAIL_MAP_FRAME_CLASS =
  'ilkkun-map-frame w-full min-w-0 overflow-hidden rounded-xl border border-white/50';
