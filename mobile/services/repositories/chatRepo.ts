
import { httpClient } from '../api/httpClient';
import { offlineStore } from '../storage/offlineStore';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isAi: boolean;
  /** 매칭·거래 채팅 로컬 저장용 첨부 (data URL) */
  imageDataUrl?: string;
}

export interface ChatRoom {
  id: string;
  userId: string;
  userName: string;
  userRole: string; // 'Worker' | 'Employer'
  lastMessage: string;
  lastTimestamp: string;
  unreadCount: number;
  avatar?: string;
}

export const chatRealRepo = {
  getChatRooms: async (signal?: AbortSignal): Promise<ChatRoom[]> => {
    return httpClient(`/chats/rooms`, { method: 'GET', signal });
  },
  getMessages: async (roomId: string, signal?: AbortSignal): Promise<ChatMessage[]> => {
    const CACHE_KEY = `chat_messages_${roomId}`;
    try {
      const data = await httpClient(`/chats/${roomId}/messages`, { method: 'GET', signal });
      offlineStore.set(CACHE_KEY, data);
      return data;
    } catch (_error) {
      console.warn('Chat fetch failed, falling back to cache');
      // Access the .value property of the object returned by offlineStore.get
      return offlineStore.get<ChatMessage[]>(CACHE_KEY).value || [];
    }
  },
  sendMessage: async (roomId: string, message: Partial<ChatMessage>): Promise<ChatMessage> => {
    return httpClient(`/chats/${roomId}/messages`, { method: 'POST', body: JSON.stringify(message) });
  }
};
