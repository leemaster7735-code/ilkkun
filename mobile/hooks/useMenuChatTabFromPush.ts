import { useEffect } from 'react';
import {
  dispatchOpenMemberChatRoom,
  peekPendingMemberChatRoom,
} from '../services/chat/openChatFromNotification';

/** 메뉴 PageMain — 푸시 탭 시 해당 메뉴 「채팅」 탭으로 전환 */
export function useMenuChatTabFromPush(
  pageTitle: string,
  switchToChatTab: () => void,
): void {
  useEffect(() => {
    const page = String(pageTitle || '').trim();
    if (!page) return;

    const maybeSwitch = (roomKey?: string) => {
      const rk =
        String(roomKey || '').trim() ||
        peekPendingMemberChatRoom(page);
      if (!rk) return;
      switchToChatTab();
    };

    const onMemberChat = (e: Event) => {
      const d = (e as CustomEvent<{ roomKey?: string; pageTitle?: string }>).detail;
      if (String(d?.pageTitle || '').trim() !== page) return;
      maybeSwitch(d?.roomKey);
    };

    window.addEventListener('ilkkun-open-member-chat-room', onMemberChat as EventListener);
    maybeSwitch();
    return () => {
      window.removeEventListener('ilkkun-open-member-chat-room', onMemberChat as EventListener);
    };
  }, [pageTitle, switchToChatTab]);
}
