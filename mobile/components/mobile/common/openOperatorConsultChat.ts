import { AppView } from '../../../types';

/** 전역 운영채팅 화면(TradeChatView) — 운영관리자 1:1 상담만. 매칭 채팅은 메뉴 *ChatTab */
export function dispatchOpenOperatorConsultChat(
  setCurrentView?: (view: unknown) => void,
  kind: 'general' | 'adInquiry' = 'general',
): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('ilkkun-open-trade-chat', {
        detail: { openAdminSupport: true, adminSupportKind: kind },
      }),
    );
  }
  setCurrentView?.(AppView.MOBILE_TRADE_CHAT);
}
