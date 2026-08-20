/**
 * 메뉴 전용 useLocalTradeRoomChat — 해당 메뉴 ChatStore 의 append/subscribe 만 사용.
 */
import { useEffect, useState, useCallback } from 'react';
import type { ChatMessage } from '../repositories/chatRepo';
import type { MenuTradeChatStoreApi } from './bindMenuTradeChatStore';

export type LocalTradeRoomChatOptions = {
  outboundSenderId?: string;
  outboundSenderName?: string;
};

function tradeMsgToChatMessage(m: {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  imageDataUrl?: string;
}): ChatMessage {
  return {
    id: m.id,
    senderId: m.senderId,
    senderName: m.senderName,
    text: m.text,
    timestamp: m.timestamp,
    isAi: false,
    ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
  };
}

export function createMenuLocalTradeRoomChatHook(store: MenuTradeChatStoreApi) {
  return function useLocalTradeRoomChat(
    roomKey: string | null,
    currentUser: { id: string; name: string },
    options?: LocalTradeRoomChatOptions,
  ) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const senderId = String(options?.outboundSenderId || currentUser.id);
    const senderName = String(options?.outboundSenderName || currentUser.name);

    useEffect(() => {
      if (!roomKey || !currentUser.id) {
        setMessages([]);
        return;
      }
      const sync = () => {
        setMessages(
          store.loadTradeMessagesForUser(roomKey, currentUser.id).map(tradeMsgToChatMessage),
        );
      };
      sync();
      return store.subscribeTradeRoom(roomKey, sync, {
        remotePull: true,
        viewerUserId: currentUser.id,
        viewerUserName: currentUser.name,
      });
    }, [roomKey, currentUser.id]);

    const sendMessage = useCallback(
      async (text: string, imageDataUrl?: string) => {
        if (!roomKey || !currentUser.id) return;
        const t = String(text ?? '').trim();
        const img = String(imageDataUrl ?? '').trim();
        if (!t && !img) return;
        store.appendTradeMessage(roomKey, {
          senderId,
          senderName,
          text: t || (img ? '[사진]' : ''),
          ...(img ? { imageDataUrl: img } : {}),
        });
      },
      [roomKey, currentUser.id, senderId, senderName],
    );

    return { messages, sendMessage };
  };
}
