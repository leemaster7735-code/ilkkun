/**
 * 부동산 전용 채팅 훅 — chatService/tradeChatStore 직접 import 금지.
 */
import { useChatService } from '../chat/chatService';
import { createMenuLocalTradeRoomChatHook } from '../menuIsolation/bindMenuChatService';
import { storeTransferTradeChatApi } from './storeTransferChatStore';

export type { ChatMessage } from '../repositories/chatRepo';
export { useChatService };

export const useLocalTradeRoomChat = createMenuLocalTradeRoomChatHook(storeTransferTradeChatApi);
