/**
 * 메뉴별 매칭 채팅 — 매칭·진행 중일 때만 runtime ON.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';
import {
  menuScopeHasActiveProgressChat,
  type MemberTradeChatMenuScope,
  type MemberTradeChatPollViewer,
} from '../services/menuIsolation/menuActiveProgressTradeChat';
import { GUIN_MH_SYNC_EVENT } from '../services/guin/guinMhSyncEvents';
import { SEEKER_MH_SYNC_EVENT } from '../services/gujik/gujikMhSyncEvents';
import { DAILY_MH_SYNC_EVENT } from '../services/daily/dailyMhSyncEvents';
import { ALBA_MH_SYNC_EVENT } from '../services/alba/albaMhSyncEvents';
import { RECRUIT_MH_SYNC_EVENT } from '../services/matchHistory/recruitMatchSyncEvents';

const MH_WAKE_EVENTS = [
  GUIN_MH_SYNC_EVENT,
  SEEKER_MH_SYNC_EVENT,
  DAILY_MH_SYNC_EVENT,
  ALBA_MH_SYNC_EVENT,
  RECRUIT_MH_SYNC_EVENT,
] as const;

export function isMenuChatRuntimeActive(
  viewer: MemberTradeChatPollViewer,
  menuScope: MemberTradeChatMenuScope,
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid || menuScope === 'shared') return false;
  return menuScopeHasActiveProgressChat(viewer, menuScope);
}

export function useMenuChatRuntimeGate(opts: {
  menuScope: MemberTradeChatMenuScope;
  authUserId?: string;
  userName?: string;
  active?: boolean;
}): boolean {
  const { menuScope, authUserId, userName, active = true } = opts;
  const uid = String(authUserId || '').trim();

  const compute = useCallback((): boolean => {
    if (!uid) return false;
    return isMenuChatRuntimeActive({ authUserId: uid, userName }, menuScope);
  }, [uid, userName, menuScope]);

  const [runtimeOn, setRuntimeOn] = useState(compute);

  const wakeTimerRef = useRef<number | null>(null);

  const refresh = useCallback(() => {
    setRuntimeOn(compute());
  }, [compute]);

  const debouncedRefresh = useCallback(() => {
    if (wakeTimerRef.current != null) window.clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = window.setTimeout(() => {
      wakeTimerRef.current = null;
      refresh();
    }, 350);
  }, [refresh]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!active) return;
    const onWake = () => debouncedRefresh();
    for (const ev of MH_WAKE_EVENTS) {
      window.addEventListener(ev, onWake);
    }
    const unsubJobs = subscribeToEvent(EVENT_TOPICS.JOBS_LIST_REFRESH, onWake);
    return () => {
      for (const ev of MH_WAKE_EVENTS) {
        window.removeEventListener(ev, onWake);
      }
      unsubJobs();
      if (wakeTimerRef.current != null) {
        window.clearTimeout(wakeTimerRef.current);
        wakeTimerRef.current = null;
      }
    };
  }, [active, debouncedRefresh]);

  if (!active) return false;
  return runtimeOn;
}
