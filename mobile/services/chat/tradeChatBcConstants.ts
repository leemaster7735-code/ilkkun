/** BroadcastChannel 접두 — tradeChatStore·메뉴 ChatStore 순환 import 방지용 단독 모듈 */
export const TRADE_CHAT_BC = 'ilkkun_trade_chat_bc';

export function tradeChatBcName(scope: string): string {
  const s = String(scope || '').trim() || 'shared';
  return s === 'shared' ? TRADE_CHAT_BC : `${TRADE_CHAT_BC}_${s}`;
}
