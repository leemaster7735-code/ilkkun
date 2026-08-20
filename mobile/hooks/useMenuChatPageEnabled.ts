/**
 * 메뉴별 채팅 페이지 활성 규칙 (모바일 SSOT)
 *
 * - 매칭·진행 중 MH 가 있을 때만 채팅 탭 활성 (없으면 비활성 표시, 숨기지 않음)
 * - 진행 건 없음·매칭완료·취소 시 자동 비활성 (목록 탭 복귀·백그라운드 중단)
 */
import { useEffect } from 'react';
import {
  menuScopeFromPageTitle,
  menuScopeHasActiveProgressChat,
} from '../services/menuIsolation/menuActiveProgressTradeChat';
import { useMenuChatRuntimeGate } from './useMenuChatRuntimeGate';

/** 현재 메뉴에 진행·매칭 중 채팅 대상이 있는지 */
export function useMenuChatPageEnabled(opts: {
  pageTitle: string;
  authUserId?: string;
  userName?: string;
}): boolean {
  const menuScope = menuScopeFromPageTitle(opts.pageTitle);
  return useMenuChatRuntimeGate({
    menuScope,
    authUserId: opts.authUserId,
    userName: opts.userName,
    active: menuScope !== 'shared',
  });
}

/** 채팅 비활성 시 채팅 탭에 머물지 않고 fallback 탭으로 자동 전환 */
export function useMenuChatPageTabGuard<T extends string>(opts: {
  chatPageEnabled: boolean;
  activeTab: T;
  setActiveTab: (tab: T) => void;
  chatTabId: T;
  fallbackTab: T;
}): void {
  const { chatPageEnabled, activeTab, setActiveTab, chatTabId, fallbackTab } = opts;
  useEffect(() => {
    if (!chatPageEnabled && activeTab === chatTabId) {
      setActiveTab(fallbackTab);
    }
  }, [chatPageEnabled, activeTab, setActiveTab, chatTabId, fallbackTab]);
}

/** 탭 전환 — 채팅 비활성 시 chat 탭 선택 차단 */
export function guardMenuChatTabChange<T extends string>(
  nextTab: T,
  chatTabId: T,
  chatPageEnabled: boolean,
): T | null {
  if (nextTab === chatTabId && !chatPageEnabled) return null;
  return nextTab;
}

/** 동기 판정 (테스트·비 React) */
export function isMenuChatPageEnabledForViewer(
  pageTitle: string,
  authUserId?: string,
  userName?: string,
): boolean {
  const menuScope = menuScopeFromPageTitle(pageTitle);
  if (menuScope === 'shared') return false;
  return menuScopeHasActiveProgressChat({ authUserId, userName }, menuScope);
}
