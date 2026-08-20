/**
 * AI ON 중 WebView 지도 GPS 샘플링 금지 — Native FGS 와 중복 수집·발열 방지.
 * 제안 오버레이(#ilkkun-errand-ai-overlay)에서도 Native 세션이면 WebView GPS 를 켜지 않는다.
 */
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { readErrandAiSession } from './errandAiAutoDispatchSession';

/** true 이면 AI Native GPS 세션이 켜져 있음 */
export function isErrandAiNativeGpsSessionActive(): boolean {
  try {
    return readErrandAiSession().enabled === true;
  } catch {
    return false;
  }
}

/** AI 자동배차 전용 전면 페이지가 떠 있는지 */
export function isErrandAiProposalOverlayActive(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('ilkkun-errand-ai-overlay');
  if (!el) return false;
  return el.getAttribute('data-errand-ai-overlay') === 'active';
}

/** 요청값과 AI 세션을 반영한 최종 enableUserGps */
export function resolveErrandMapEnableUserGps(requested?: boolean): boolean {
  if (!requested) return false;
  /** Native AI ON: FGS 전담 — 제안 오버레이 포함 WebView GPS 이중 수집 금지 */
  if (isErrandAiNativeGpsSessionActive() && safeCapacitorIsNativeAppShell()) return false;
  return true;
}
