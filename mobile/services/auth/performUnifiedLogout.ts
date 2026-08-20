/**
 * 통합 로그아웃 — 토큰·네이티브 FGS·AI 세션·SSE·FCM을 원자적으로 정리.
 */
import { AppView } from '../../types';
import { bustActiveMemberTradeProgressCache } from '../menuIsolation/menuActiveProgressTradeChat';
import { disableErrandAiAutoDispatchForLogout } from '../errand/errandAiLogoutCleanup';
import { RealtimeClient } from '../realtime';
import { clearAppIdleDocumentState } from '../runtime/syncAppIdleDocumentState';
import { clearCurrentLoginId } from '../profile/memberProfileStore';
import { clearAllJobsLiveListCaches } from '../repositories/jobsListCache';
import { clearErrandAiHandledProposals } from '../errand/errandAiAutoDispatchRuntime';
import { shutdownPerfTrace } from '../debug/perfTrace';
import { stopRemoteConfigSync } from '../config/remoteSync';
import { showAppAlert } from '../ui/appAlertStore';

export type PerformUnifiedLogoutOpts = {
  authLogout: () => void;
  systemLogout?: () => void;
  setCurrentView?: (view: AppView) => void;
  message?: string;
  /** true 면 로그인 화면 이동·알림 생략 (내부 재호출 방지) */
  skipNavigate?: boolean;
};

let logoutInFlight: Promise<void> | null = null;

export async function performUnifiedLogout(opts: PerformUnifiedLogoutOpts): Promise<void> {
  if (logoutInFlight) return logoutInFlight;

  logoutInFlight = (async () => {
    try {
      await disableErrandAiAutoDispatchForLogout();
    } catch (e) {
      console.warn('[performUnifiedLogout] errand AI cleanup failed', e);
    }

    shutdownPerfTrace();
    stopRemoteConfigSync();

    try {
      RealtimeClient.instance.releaseSse();
    } catch {
      /* ignore */
    }

    bustActiveMemberTradeProgressCache();
    clearAllJobsLiveListCaches();
    clearErrandAiHandledProposals();
    clearAppIdleDocumentState();
    clearCurrentLoginId();

    try {
      opts.authLogout();
    } catch (e) {
      console.warn('[performUnifiedLogout] authLogout failed', e);
    }

    try {
      opts.systemLogout?.();
    } catch (e) {
      console.warn('[performUnifiedLogout] systemLogout failed', e);
    }

    if (!opts.skipNavigate && opts.setCurrentView) {
      opts.setCurrentView(AppView.MOBILE_LOGIN);
    }

    if (opts.message) {
      showAppAlert(opts.message);
    }
  })().finally(() => {
    logoutInFlight = null;
  });

  return logoutInFlight;
}
