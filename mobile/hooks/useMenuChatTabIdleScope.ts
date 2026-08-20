/**
 * 메뉴 채팅 탭 — 진행·매칭 없으면 구독·폴링·목록 로드 중단 및 상태 리셋.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import { RECRUIT_MH_SYNC_EVENT } from '../services/matchHistory/recruitMatchSyncEvents';
import { GUIN_MH_SYNC_EVENT } from '../services/guin/guinMhSyncEvents';
import { SEEKER_MH_SYNC_EVENT } from '../services/gujik/gujikMhSyncEvents';
import { DAILY_MH_SYNC_EVENT } from '../services/daily/dailyMhSyncEvents';
import { ALBA_MH_SYNC_EVENT } from '../services/alba/albaMhSyncEvents';
import {
  menuScopeFromPageTitle,
  menuScopeHasActiveProgressChat,
  type MemberTradeChatMenuScope,
} from '../services/menuIsolation/menuActiveProgressTradeChat';

const MH_SYNC_EVENTS = [
  RECRUIT_MH_SYNC_EVENT,
  GUIN_MH_SYNC_EVENT,
  SEEKER_MH_SYNC_EVENT,
  DAILY_MH_SYNC_EVENT,
  ALBA_MH_SYNC_EVENT,
] as const;

export function useMenuChatTabIdleScope(params: {
  pageTitle: string;
  authUserId?: string;
  userName?: string;
  active: boolean;
  onIdleReset: () => void;
}): { hasActiveProgress: boolean; menuScope: MemberTradeChatMenuScope } {
  const { pageTitle, authUserId, userName, active, onIdleReset } = params;
  const menuScope = menuScopeFromPageTitle(pageTitle);
  const onIdleResetRef = useRef(onIdleReset);
  onIdleResetRef.current = onIdleReset;

  const [hasActiveProgress, setHasActiveProgress] = useState(() =>
    menuScopeHasActiveProgressChat({ authUserId, userName }, menuScope),
  );

  const recompute = useCallback(() => {
    setHasActiveProgress(menuScopeHasActiveProgressChat({ authUserId, userName }, menuScope));
  }, [authUserId, userName, menuScope]);

  useEffect(() => {
    recompute();
    if (!active) return;
    const unsubJobs = subscribeToEvent(EVENT_TOPICS.JOBS_LIST_REFRESH, recompute);
    const onMh = () => recompute();
    for (const ev of MH_SYNC_EVENTS) {
      window.addEventListener(ev, onMh);
    }
    const onStorage = () => recompute();
    window.addEventListener('storage', onStorage);
    return () => {
      unsubJobs();
      for (const ev of MH_SYNC_EVENTS) {
        window.removeEventListener(ev, onMh);
      }
      window.removeEventListener('storage', onStorage);
    };
  }, [recompute, active]);

  useEffect(() => {
    if (!active || !hasActiveProgress) {
      onIdleResetRef.current();
    }
  }, [active, hasActiveProgress]);

  return { hasActiveProgress, menuScope };
}
