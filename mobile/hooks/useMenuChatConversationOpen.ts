import { useCallback, useState } from 'react';

/** 메뉴 채팅 탭 — 1:1 방 진입 시 상단 3탭바 숨김(앱 제목바↔채팅 제목바 간격 최소화) */
export function useMenuChatConversationOpen() {
  const [chatConversationOpen, setChatConversationOpen] = useState(false);
  const onConversationOpenChange = useCallback((open: boolean) => {
    setChatConversationOpen(open);
  }, []);
  return { chatConversationOpen, onConversationOpenChange };
}
