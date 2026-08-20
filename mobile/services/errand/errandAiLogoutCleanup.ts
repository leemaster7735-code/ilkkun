/**
 * 로그아웃·세션 만료 시 심부름 AI 런타임·네이티브 FGS 일괄 정지.
 */
import {
  clearErrandAiHandledProposals,
  clearErrandAiProposalJob,
  clearErrandAiProposalQueue,
  setErrandAiRuntimeState,
} from './errandAiAutoDispatchRuntime';
import {
  ERRAND_AI_AUTO_DISPATCH_LS_KEY,
  readErrandAiSession,
  sessionOnDisable,
  writeErrandAiSession,
} from './errandAiAutoDispatchSession';
import { readLastErrandAiGps } from './errandAiLastGps';
import {
  clearErrandDriverLocationThrottle,
  postErrandDriverLocation,
} from './errandDispatchApi';
import { stopErrandAiNativeGps } from './errandAiNativeGps';

const LEGACY_ERRAND_AI_LS_KEY = 'errand_ai_auto_dispatch';

export function clearErrandAiSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ERRAND_AI_AUTO_DISPATCH_LS_KEY);
    window.localStorage.removeItem(LEGACY_ERRAND_AI_LS_KEY);
  } catch {
    /* ignore */
  }
}

/** AI OFF + 네이티브 GPS/FGS 정지 + 런타임·LS 정리 (React 훅 불필요) */
export async function disableErrandAiAutoDispatchForLogout(): Promise<void> {
  const last = readLastErrandAiGps();
  if (last) {
    try {
      clearErrandDriverLocationThrottle();
      await postErrandDriverLocation({
        lat: last.lat,
        lng: last.lng,
        isOnline: false,
        force: true,
      });
    } catch {
      /* ignore */
    }
  }

  try {
    await stopErrandAiNativeGps();
  } catch {
    /* ignore */
  }

  clearErrandAiSessionStorage();
  const next = sessionOnDisable();
  writeErrandAiSession(next);
  setErrandAiRuntimeState((prev) => ({ ...prev, session: next }));
  clearErrandAiProposalQueue();
  clearErrandAiProposalJob();
  clearErrandAiHandledProposals();

  /** 런타임이 LS 없이 enabled 로 읽는 회귀 방지 */
  if (readErrandAiSession().enabled) {
    writeErrandAiSession(sessionOnDisable());
  }
}
