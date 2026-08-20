/**
 * 심부름 전용 채팅 훅 — chatService/tradeChatStore 직접 import 금지.
 */
import { useChatService } from '../chat/chatService';
import { createMenuLocalTradeRoomChatHook } from '../menuIsolation/bindMenuChatService';
import { errandTradeChatApi } from './errandChatStore';

export type { ChatMessage } from '../repositories/chatRepo';
export { useChatService };

export const useLocalTradeRoomChat = createMenuLocalTradeRoomChatHook(errandTradeChatApi);
