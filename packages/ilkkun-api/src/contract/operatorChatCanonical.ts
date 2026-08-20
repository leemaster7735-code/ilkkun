/**
 * 홈 메뉴 「운영채팅」 — 운영자 1:1 실시간 상담 전용.
 *
 * - 화면: `TradeChatView` (`AppView.MOBILE_TRADE_CHAT`)
 * - API: `/api/v2/messages` (`messages_v2_rooms`)
 * - 구인·구직·일당·아르바이트·부동산·상품판매·심부름 페이지 탭 「채팅」과는 별개
 *   (그쪽은 trade-chat / `*ChatTab`, 표기명은 「채팅」 유지)
 *
 * 메뉴 페이지 탭 라벨 `채팅` 을 이 상수와 비교하지 마세요.
 */
export const OPERATOR_CHAT_PAGE_TITLE = '운영채팅' as const;

/** DB·구 클라·홈 메뉴에 남아 있을 수 있는 예전 표기 (운영채팅 전용 별칭) */
export const OPERATOR_CHAT_PAGE_TITLE_LEGACY = '채팅' as const;

/**
 * 홈 메뉴·전역 화면 제목·페이지 공지/광고 슬롯이 운영채팅인지.
 * 메뉴 페이지 탭 id `chat` / 라벨 `채팅` 판별에 쓰지 말 것.
 */
export function isOperatorChatHomeMenuLabel(pageTitle: string): boolean {
  const t = String(pageTitle || '').trim();
  return t === OPERATOR_CHAT_PAGE_TITLE || t === OPERATOR_CHAT_PAGE_TITLE_LEGACY;
}
