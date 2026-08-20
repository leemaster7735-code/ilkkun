import { useEffect, useReducer, useRef, useCallback } from 'react';
import { ADMIN_API_POLL_MS } from '../admin/adminApiPollInterval';
import { chatRepo } from '../repositories';
import { ChatMessage } from '../repositories/chatRepo';
import { generateAiSupportReply } from './aiChatService';
import { pushService } from '../notification/pushService';

type RawChatMessage = ChatMessage & Record<string, unknown>;

function coalesceImageUrls(value: unknown): string[] {
  if (value == null) return [];
  if (typeof value === 'string' && value.trim().length > 0) {
    return [value.trim()];
  }
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0) out.push(item);
    else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      const u = o.url ?? o.href ?? o.src ?? o.path;
      if (typeof u === 'string' && u.length > 0) out.push(u);
    }
  }
  return out;
}

/** GET/POST 응답에서 image_urls·attachments[] 등을 imageUrls 로 통일 */
export function normalizeChatMessage(m: RawChatMessage): ChatMessage {
  const buckets: unknown[] = [
    m.imageUrls,
    m.image_urls,
    m.images,
    m.attachment_urls,
    m.attachmentUrls,
    m.attachments,
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const b of buckets) {
    for (const u of coalesceImageUrls(b)) {
      if (!seen.has(u)) {
        seen.add(u);
        urls.push(u);
      }
    }
  }
  return {
    id: String(m.id),
    senderId: String(m.senderId ?? m.sender_id ?? ''),
    senderName: String(m.senderName ?? m.sender_name ?? ''),
    text: String(m.text ?? ''),
    timestamp: String(m.timestamp ?? ''),
    isAi: !!(m.isAi ?? m.is_ai),
    imageUrls: urls.length ? urls : undefined,
  };
}

type ChatState = {
  messages: ChatMessage[];
  loading: boolean;
};

type ChatAction =
  | { type: 'SET_MESSAGES'; messages: ChatMessage[] }
  | { type: 'ADD_MESSAGE'; message: ChatMessage }
  | { type: 'SET_LOADING'; loading: boolean };

const chatReducer = (state: ChatState, action: ChatAction): ChatState => {
  switch (action.type) {
    case 'SET_MESSAGES':
      return { ...state, messages: action.messages };
    case 'ADD_MESSAGE':
      if (state.messages.some((m) => m.id === action.message.id)) return state;
      return { ...state, messages: [...state.messages, action.message] };
    case 'SET_LOADING':
      return { ...state, loading: action.loading };
    default:
      return state;
  }
};

/** 운영관리자 패널: 내 전송에는 AI 없음, 회원 쪽 새 메시지(폴링)에만 AI 응답 */
export type ChatViewerRole = 'admin' | 'member';

type UseChatOptions = {
  viewerRole?: ChatViewerRole;
};

export const useChatService = (
  roomId: string,
  currentUser: { id: string; name: string },
  options?: UseChatOptions,
) => {
  const [state, dispatch] = useReducer(chatReducer, { messages: [], loading: false });
  const pollTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  /** 폴링 GET이 첨부 배열을 생략할 때(에코 불완전) 클라이언트가 보낸 data URL 을 id 기준으로 보강 */
  const attachmentEchoByIdRef = useRef<Map<string, string[]>>(new Map());
  const viewerRole = options?.viewerRole ?? 'member';

  const echoKey = useCallback((messageId: string) => `${roomId}:${messageId}`, [roomId]);

  const postAiResponse = useCallback(
    async (text: string, imageUrls: string[]) => {
      const aiText = await generateAiSupportReply(text.trim(), imageUrls || []);
      const aiMsg = await chatRepo.sendMessage(roomId, {
        senderId: 'ai_bot',
        senderName: '일꾼 AI상담원',
        text: aiText,
        isAi: true,
      });
      dispatch({ type: 'ADD_MESSAGE', message: normalizeChatMessage(aiMsg as RawChatMessage) });
      lastMessageIdRef.current = aiMsg.id;
      pushService.showLocalNotification(
        'AI상담원 답변',
        aiText.length > 140 ? `${aiText.slice(0, 137)}…` : aiText,
      );
    },
    [roomId],
  );

  const fetchMessages = useCallback(async () => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      const raw = await chatRepo.getMessages(roomId, abortControllerRef.current.signal);
      const echo = attachmentEchoByIdRef.current;
      const data = raw.map((m) => normalizeChatMessage(m as RawChatMessage)).map((m) => {
        const held = echo.get(echoKey(m.id));
        if (held?.length && (!m.imageUrls || m.imageUrls.length === 0)) {
          return { ...m, imageUrls: [...held] };
        }
        if (m.imageUrls?.length) echo.delete(echoKey(m.id));
        return m;
      });
      const beforeId = lastMessageIdRef.current;
      const sessionClosed = (await chatRepo.isSessionClosed?.(roomId)) === true;

      if (data.length > 0) {
        const lastMsg = data[data.length - 1];
        if (beforeId && lastMsg.id !== beforeId && lastMsg.senderId !== currentUser.id) {
          const preview =
            (lastMsg.text || '').trim() ||
            (lastMsg.imageUrls?.length ? `📷 사진 ${lastMsg.imageUrls.length}장` : '새 메시지');
          pushService.showLocalNotification(`새 메시지: ${lastMsg.senderName}`, preview);
        }
        lastMessageIdRef.current = lastMsg.id;
      }

      dispatch({ type: 'SET_MESSAGES', messages: data });

      /* 운영관리자 화면: 폴링으로 들어온 회원(비관리자) 신규 메시지에만 AI 자동 응답 — 종료된 방은 제외 */
      if (!sessionClosed && viewerRole === 'admin' && data.length > 0) {
        const last = data[data.length - 1];
        const arrived = beforeId !== null && last.id !== beforeId;
        if (
          arrived &&
          !last.isAi &&
          last.senderId !== 'ai_bot' &&
          last.senderId !== currentUser.id
        ) {
          void postAiResponse(last.text || '', last.imageUrls ?? []).catch((err) =>
            console.error('AI reply (poll):', err),
          );
        }
      }
    } catch (err: unknown) {
      if ((err as { name?: string }).name !== 'AbortError') console.error('Chat fetch error:', err);
    }
  }, [roomId, currentUser.id, viewerRole, postAiResponse, echoKey]);

  const sendMessage = useCallback(
    async (payload: { text: string; imageUrls?: string[] }) => {
      if ((await chatRepo.isSessionClosed?.(roomId)) === true) {
        throw new Error('종료된 상담방입니다. 메시지를 보내거나 받을 수 없습니다.');
      }
      const text = payload.text ?? '';
      const imageUrls = payload.imageUrls?.filter(Boolean);
      if (!text.trim() && !imageUrls?.length) return;

      const userMsg = await chatRepo.sendMessage(roomId, {
        senderId: currentUser.id,
        senderName: currentUser.name,
        text: text.trim(),
        imageUrls: imageUrls?.length ? imageUrls : undefined,
        isAi: false,
      });
      const normalized = normalizeChatMessage(userMsg as RawChatMessage);
      const mergedUrls =
        normalized.imageUrls?.length ? normalized.imageUrls : imageUrls?.length ? imageUrls : undefined;
      const out: ChatMessage = { ...normalized, imageUrls: mergedUrls };
      if (mergedUrls?.length) attachmentEchoByIdRef.current.set(echoKey(out.id), [...mergedUrls]);
      dispatch({ type: 'ADD_MESSAGE', message: out });
      lastMessageIdRef.current = out.id;

      /* 회원/비회원(운영관리자 패널이 아닌 뷰)이 보낼 때만 AI 후속 응답 */
      if (viewerRole !== 'admin') {
        setTimeout(() => {
          void postAiResponse(text.trim(), imageUrls || []).catch((err) =>
            console.error('AI reply (send):', err),
          );
        }, 1200);
      }
    },
    [roomId, currentUser.id, currentUser.name, viewerRole, postAiResponse, echoKey],
  );

  useEffect(() => {
    lastMessageIdRef.current = null;
    pushService.requestPermission();

    void fetchMessages();
    pollTimerRef.current = window.setInterval(() => void fetchMessages(), ADMIN_API_POLL_MS);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [roomId, fetchMessages]);

  return { messages: state.messages, sendMessage, refresh: fetchMessages };
};
