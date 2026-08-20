/**
 * 앱 실시간 수요 — SSE·Host·폴링 게이트 SSOT.
 *
 * - ErrandAiAutoDispatchHost / AI GPS: AI 세션 ON만
 * - 채팅·SSE(거래 MH): 진행 MH — 메뉴 스코프별로 목록 폴링 분리
 * - 타 메뉴 MH만으로 전역 Host·무관 메뉴 폴링을 깨우지 않음
 */
import {
  hasActiveMemberTradeProgress,
  type MemberTradeChatPollViewer,
} from '../menuIsolation/menuActiveProgressTradeChat';
import { readErrandAiSession } from '../errand/errandAiAutoDispatchSession';

export function hasAppAiRealtimeDemand(): boolean {
  if (typeof window === 'undefined') return false;
  return readErrandAiSession().enabled === true;
}

/** 채팅 HTTP·SSE 유지 — 진행 MH (AI OFF여도 해당 메뉴 거래 진행 시) */
export function hasAppTradeChatRealtimeDemand(viewer: MemberTradeChatPollViewer): boolean {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return false;
  return hasActiveMemberTradeProgress(viewer);
}

/** ErrandAiAutoDispatchHost — AI ON (로그인 여부는 HostGate) */
export function shouldMountErrandAiDispatchHost(_viewer?: MemberTradeChatPollViewer): boolean {
  return hasAppAiRealtimeDemand();
}

/**
 * 레거시 호환 — AI ON 또는 진행 MH (커뮤니티·idle 게이트).
 * 메뉴 목록 폴링은 `useMenuRealtimeDemand(menuScope)` 사용.
 */
export function hasAppRealtimeDemand(viewer: MemberTradeChatPollViewer): boolean {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return false;
  if (hasAppAiRealtimeDemand()) return true;
  return hasAppTradeChatRealtimeDemand(viewer);
}
