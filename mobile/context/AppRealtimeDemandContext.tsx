/**
 * 앱 전역 실시간 수요 — MobileApp 1곳에서만 MH wake 리스너 등록.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  hasActiveMemberTradeProgress,
  hasActiveMemberTradeProgressForMenu,
  subscribeMemberTradeProgressInvalidate,
  type MemberTradeChatMenuScope,
  type MemberTradeChatPollViewer,
} from '../services/menuIsolation/menuActiveProgressTradeChat';
import {
  getErrandAiRuntimeState,
  subscribeErrandAiRuntime,
} from '../services/errand/errandAiAutoDispatchRuntime';
import { readErrandAiSession } from '../services/errand/errandAiAutoDispatchSession';

type AppRealtimeDemandContextValue = {
  /** 심부름 AI 세션 ON */
  aiOn: boolean;
  /** 진행 MH 1건 이상(채팅·SSE용) */
  tradeProgressActive: boolean;
  /** ErrandAiAutoDispatchHost 마운트 — AI ON만 */
  errandAiHostDemand: boolean;
  /** 메뉴 목록 fast poll — 해당 메뉴 MH 또는 AI ON */
  menuListRealtimeDemand: (menuScope: MemberTradeChatMenuScope) => boolean;
  /** 커뮤니티·광고 등 — AI ON 또는 진행 MH */
  contentRealtimeDemand: boolean;
};

const AppRealtimeDemandContext = createContext<AppRealtimeDemandContextValue | null>(null);

export function AppRealtimeDemandProvider({
  authUserId,
  userName,
  children,
}: {
  authUserId?: string;
  userName?: string;
  children: React.ReactNode;
}) {
  const viewerRef = useRef<MemberTradeChatPollViewer>({ authUserId, userName });
  viewerRef.current = { authUserId, userName };

  const runtimeSessionEnabled = useSyncExternalStore(
    subscribeErrandAiRuntime,
    () => getErrandAiRuntimeState().session.enabled === true,
    () => readErrandAiSession().enabled === true,
  );

  const aiOn = runtimeSessionEnabled || readErrandAiSession().enabled === true;

  const tradeProgressActive = useSyncExternalStore(
    subscribeMemberTradeProgressInvalidate,
    () => hasActiveMemberTradeProgress(viewerRef.current),
    () => false,
  );

  const value = useMemo<AppRealtimeDemandContextValue>(() => {
    const viewer = viewerRef.current;
    return {
      aiOn,
      tradeProgressActive,
      errandAiHostDemand: aiOn,
      /**
       * AI ON 은 **심부름 제안 수신**일 뿐 목록 신선도와 무관하다. 예전엔 AI ON 이면
       * 모든 메뉴가 live 로 취급돼 불필요한 목록 GET·리렌더가 돌았다(발열).
       */
      menuListRealtimeDemand: (menuScope: MemberTradeChatMenuScope) => {
        if (!String(authUserId || '').trim()) return false;
        return hasActiveMemberTradeProgressForMenu(menuScope, viewer);
      },
      /** 광고 캐러셀(3초)·장식 애니메이션 — AI ON 으로 켜지 않는다 */
      contentRealtimeDemand: tradeProgressActive,
    };
  }, [aiOn, tradeProgressActive, authUserId]);

  return (
    <AppRealtimeDemandContext.Provider value={value}>
      {children}
    </AppRealtimeDemandContext.Provider>
  );
}

function useDemandCtx(): AppRealtimeDemandContextValue {
  const ctx = useContext(AppRealtimeDemandContext);
  if (!ctx) {
    throw new Error('AppRealtimeDemand hooks must be used within AppRealtimeDemandProvider');
  }
  return ctx;
}

/** @deprecated 컨텍스트 contentRealtimeDemand 사용 권장 */
export function useAppRealtimeDemand(): boolean {
  return useDemandCtx().contentRealtimeDemand;
}

export function useMenuRealtimeDemand(menuScope: MemberTradeChatMenuScope): boolean {
  const ctx = useDemandCtx();
  return ctx.menuListRealtimeDemand(menuScope);
}

export function useErrandAiHostDemand(): boolean {
  return useDemandCtx().errandAiHostDemand;
}

export function useTradeProgressActive(): boolean {
  return useDemandCtx().tradeProgressActive;
}

export function useContentRealtimeDemand(): boolean {
  return useDemandCtx().contentRealtimeDemand;
}
