
import { useEffect, useState, useRef, useReducer, useCallback } from 'react';
import { chatRealRepo as chatRepo } from '../repositories/chatRepo';
import { ChatMessage } from '../repositories/chatRepo';
import { generateAiChatResponse } from './aiChatService';
import { notifyMemberIncomingMessage, pushService } from '../notification/pushService';
import {
  appendTradeMessage,
  loadTradeMessagesForUser,
  subscribeTradeRoom,
} from '../menuIsolation/aggregateMenuTradeChat';
import { getMobileChatPollDisconnectedMs } from '../../constants/mobileTiming';
import { shouldAllowPeriodicHttpPoll } from '../realtime/eventDrivenPollPolicy';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

type ChatState = {
  messages: ChatMessage[];
  loading: boolean;
};

type ChatAction = 
  | { type: 'SET_MESSAGES', messages: ChatMessage[] }
  | { type: 'ADD_MESSAGE', message: ChatMessage }
  | { type: 'SET_LOADING', loading: boolean };

const chatReducer = (state: ChatState, action: ChatAction): ChatState => {
  switch (action.type) {
    case 'SET_MESSAGES': return { ...state, messages: action.messages };
    case 'ADD_MESSAGE': 
      if (state.messages.some(m => m.id === action.message.id)) return state;
      return { ...state, messages: [...state.messages, action.message] };
    case 'SET_LOADING': return { ...state, loading: action.loading };
    default: return state;
  }
};

export type UseChatServiceOptions = {
  /** true면 사용자 간 채팅만 (AI 자동 응답 없음) — 매칭 상대와의 메시지용 */
  disableAi?: boolean;
  /** false면 저장소 조회·폴링 안 함 (다른 백엔드로 메시지를 쓸 때) */
  enabled?: boolean;
};

export const useChatService = (
  roomId: string,
  currentUser: { id: string; name: string },
  options?: UseChatServiceOptions,
) => {
  const enabled = options?.enabled !== false;
  const [state, dispatch] = useReducer(chatReducer, { messages: [], loading: false });
  // Use number instead of NodeJS.Timeout for browser environments
  const pollTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);

  const fetchMessages = async () => {
    if (!enabled) {
      dispatch({ type: 'SET_MESSAGES', messages: [] });
      return;
    }
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      const data = await chatRepo.getMessages(roomId, abortControllerRef.current.signal);
      
      // 새 메시지 알림 로직
      if (data.length > 0) {
        const lastMsg = data[data.length - 1];
        if (lastMessageIdRef.current && lastMsg.id !== lastMessageIdRef.current && lastMsg.senderId !== currentUser.id) {
          notifyMemberIncomingMessage(lastMsg.id, {
            title: '일꾼',
            bodyLine: '새로운 메세지가 있습니다',
          });
        }
        lastMessageIdRef.current = lastMsg.id;
      }

      dispatch({ type: 'SET_MESSAGES', messages: data });
    } catch (err: any) {
      if (err.name !== 'AbortError') console.error('Chat fetch error:', err);
    }
  };

  const sendMessage = async (text: string) => {
    if (!enabled) return;
    if (!text.trim()) return;
    
    const userMsg = await chatRepo.sendMessage(roomId, {
      senderId: currentUser.id,
      senderName: currentUser.name,
      text,
      isAi: false
    });
    dispatch({ type: 'ADD_MESSAGE', message: userMsg });
    lastMessageIdRef.current = userMsg.id;

    if (options?.disableAi) return;

    setTimeout(async () => {
        const aiText = await generateAiChatResponse(text);
        const aiMsg = await chatRepo.sendMessage(roomId, {
            senderId: 'ai_bot',
            senderName: '일꾼 AI상담원',
            text: aiText,
            isAi: true
        });
        dispatch({ type: 'ADD_MESSAGE', message: aiMsg });
        // AI 메시지도 알림 (본인이 보낸 게 아니므로)
        notifyMemberIncomingMessage(aiMsg.id, {
          title: 'AI상담원',
          bodyLine: '새로운 메세지가 있습니다',
        });
        lastMessageIdRef.current = aiMsg.id;
    }, 1500);
  };

  useEffect(() => {
    if (!enabled) {
      dispatch({ type: 'SET_MESSAGES', messages: [] });
      return;
    }
    if (!safeCapacitorIsNativeAppShell()) {
      pushService.requestPermission().catch(() => {});
    }
    // APK: 설치 직후 권한 안내·setupFcmAfterLogin 에서 처리

    const sseBlocksPoll = () => !shouldAllowPeriodicHttpPoll('chat-service');

    const fetchMessagesSafe = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void fetchMessages();
    };

    const clearPoll = () => {
      if (pollTimerRef.current != null) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const armPoll = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        clearPoll();
        return;
      }
      if (sseBlocksPoll()) {
        clearPoll();
        return;
      }
      if (pollTimerRef.current != null) return;
      pollTimerRef.current = window.setInterval(fetchMessagesSafe, getMobileChatPollDisconnectedMs());
    };

    fetchMessagesSafe();
    armPoll();

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        fetchMessagesSafe();
      }
      armPoll();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearPoll();
      document.removeEventListener('visibilitychange', onVis);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [roomId, enabled]);

  return { messages: state.messages, sendMessage, refresh: fetchMessages };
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

/** 제목 채팅(Trade) 로컬 저장소와 동일한 방 — 매칭 모달에서 사용 */
export type LocalTradeRoomChatOptions = {
  /** 판매자 `owner:listingId` 등 — 로그인 id와 다른 발신 id */
  outboundSenderId?: string;
  outboundSenderName?: string;
};

export function useLocalTradeRoomChat(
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
      setMessages(loadTradeMessagesForUser(roomKey, currentUser.id).map(tradeMsgToChatMessage));
    };
    sync();
    return subscribeTradeRoom(roomKey, sync, {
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
      appendTradeMessage(roomKey, {
        senderId,
        senderName,
        text: t || (img ? '[사진]' : ''),
        ...(img ? { imageDataUrl: img } : {}),
      });
    },
    [roomKey, currentUser.id, senderId, senderName],
  );

  return { messages, sendMessage };
}
