
export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  /** 첨부 이미지 (data URL 또는 https URL) — 최대 6장 권장 */
  imageUrls?: string[];
  timestamp: string;
  isAi: boolean;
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
  /** 상담 종료 후 읽기 전용 — 새 문의는 createFollowUpChatRoom 으로 새 방 */
  sessionClosed?: boolean;
}

export const chatRealRepo = {
  getChatRooms: async (signal?: AbortSignal): Promise<ChatRoom[]> => {
    void signal;
    return [];
  },
  getMessages: async (roomId: string, signal?: AbortSignal): Promise<ChatMessage[]> => {
    void roomId;
    void signal;
    return [];
  },
  sendMessage: async (roomId: string, message: Partial<ChatMessage>): Promise<ChatMessage> => {
    void roomId;
    void message;
    throw new Error('다중 메시지 API는 리뉴얼을 위해 비활성화되었습니다.');
  },
  deleteChatRoom: async (roomId: string): Promise<void> => {
    void roomId;
    throw new Error('다중 메시지 API는 리뉴얼을 위해 비활성화되었습니다.');
  },
  /** 실서버 연동 시 API로 대체 */
  closeChatSession: async (_roomId: string) => {},
  isSessionClosed: async (_roomId: string) => false,
  createFollowUpChatRoom: async (_closedRoomId: string): Promise<ChatRoom> => {
    throw new Error('실서버: 상담 종료·후속 방 생성 API를 연동해 주세요.');
  },
};
