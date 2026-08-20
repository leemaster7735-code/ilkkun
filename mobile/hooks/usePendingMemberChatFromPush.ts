import { useEffect } from 'react';
import { loadTradeRoomMeta, type TradeRoomMeta } from '../services/chat/tradeChatStore';
import {
  consumePendingMemberChatRoom,
} from '../services/chat/openChatFromNotification';

type UsePendingMemberChatFromPushOpts<T> = {
  pageTitle: string;
  active?: boolean;
  buildPayload: (meta: TradeRoomMeta) => T | null;
  onOpen: (payload: T) => void;
};

/** 메뉴 ChatTab — sessionStorage·이벤트로 전달된 roomKey 를 해당 1:1 방으로 연다 */
export function usePendingMemberChatFromPush<T>({
  pageTitle,
  active = true,
  buildPayload,
  onOpen,
}: UsePendingMemberChatFromPushOpts<T>): void {
  useEffect(() => {
    if (!active) return;
    const page = String(pageTitle || '').trim();
    if (!page) return;

    const tryOpenRoomKey = (roomKey: string) => {
      const rk = String(roomKey || '').trim();
      if (!rk) return;
      const meta = loadTradeRoomMeta(rk);
      if (!meta) return;
      const payload = buildPayload(meta);
      if (payload) onOpen(payload);
    };

    const onMemberChat = (e: Event) => {
      const d = (e as CustomEvent<{ roomKey?: string; pageTitle?: string }>).detail;
      if (String(d?.pageTitle || '').trim() !== page) return;
      tryOpenRoomKey(String(d?.roomKey || ''));
    };

    window.addEventListener('ilkkun-open-member-chat-room', onMemberChat as EventListener);
    const pending = consumePendingMemberChatRoom(page);
    if (pending) tryOpenRoomKey(pending);

    return () => {
      window.removeEventListener('ilkkun-open-member-chat-room', onMemberChat as EventListener);
    };
  }, [active, pageTitle, buildPayload, onOpen]);
}
