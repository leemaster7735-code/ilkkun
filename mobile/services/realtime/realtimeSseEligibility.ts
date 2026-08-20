import { isAppForeground } from './appForegroundState';
import {
  hasAppAiRealtimeDemand,
  hasAppTradeChatRealtimeDemand,
} from '../runtime/appRealtimeDemand';

export type RealtimeSseEligibilityInput = {
  authUserId?: string;
  userName?: string;
  /** 채팅·거래 진행 중이면 SSE 유지(메시지·MH 동기화) */
  requireActiveTrade?: boolean;
};

/**
 * Phase 0 — SSE 를 열 가치가 있는지(포그라운드 + 실시간 수요).
 * 백그라운드에서는 항상 false → RealtimeClient 가 소켓을 닫는다.
 *
 * 유휴(AI OFF + 진행 MH 없음)에서는 false — 로그인만으로 SSE 를 붙잡지 않음.
 */
export function shouldHoldRealtimeSseConnection(input: RealtimeSseEligibilityInput = {}): boolean {
  if (!isAppForeground()) return false;

  const uid = String(input.authUserId || '').trim();
  if (!uid) return false;

  return hasAppAiRealtimeDemand() || hasAppTradeChatRealtimeDemand({
    authUserId: uid,
    userName: input.userName,
  });
}
