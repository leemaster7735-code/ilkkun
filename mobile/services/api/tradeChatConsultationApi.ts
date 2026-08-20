/**
 * PC 관리자 다중채팅상담(trade-chat 저장소) — 모바일 공개 조회
 * Node: GET /api/trade-chat/public-room?roomKey=...
 */
import { getApiBaseUrl } from './apiConfig';

export type TradeChatPublicMessage = {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  imageDataUrl?: string;
};

export async function fetchTradeChatPublicRoom(
  roomKey: string,
  signal?: AbortSignal,
): Promise<{ messages: TradeChatPublicMessage[]; meta: Record<string, unknown> }> {
  const base = getApiBaseUrl();
  if (!base) {
    return { messages: [], meta: {} };
  }
  const q = new URLSearchParams({ roomKey });
  const res = await fetch(`${base}/trade-chat/public-room?${q.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(t || `HTTP ${res.status}`);
  }
  return (await res.json()) as { messages: TradeChatPublicMessage[]; meta: Record<string, unknown> };
}
