/**
 * 진행내역(구 매칭내역) 상품경매 낙찰 후 — 등록자·낙찰자 전용 스레드 (로컬 + BroadcastChannel)
 */

import type { TradeChatMessage } from './tradeChatStore';
import { emitEvent, subscribeToEvent, EVENT_TOPICS } from '@ilkkun/api';

export const AUCTION_MATCH_CHAT_BC = 'ilkkun_auction_match_chat_bc';

const PREFIX = 'ilkkun_auction_mh_msg_v1_';

function msgKey(matchId: string) {
  return PREFIX + String(matchId).replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function loadAuctionMatchMessages(matchId: string): TradeChatMessage[] {
  try {
    const raw = localStorage.getItem(msgKey(matchId));
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export function appendAuctionMatchMessage(
  matchId: string,
  msg: Omit<TradeChatMessage, 'id' | 'timestamp'> & { timestamp?: string },
): void {
  const list = loadAuctionMatchMessages(matchId);
  const row: TradeChatMessage = {
    ...msg,
    id: `am_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    timestamp: msg.timestamp || new Date().toISOString(),
  };
  list.push(row);
  try {
    localStorage.setItem(msgKey(matchId), JSON.stringify(list));
  } catch {
    /* ignore */
  }
  try {
    const bc = new BroadcastChannel(AUCTION_MATCH_CHAT_BC);
    bc.postMessage({ matchId });
    bc.close();
  } catch {
    /* ignore */
  }
  emitEvent(EVENT_TOPICS.AUCTION_MATCH_CHAT, { matchId });
}

export function subscribeAuctionMatchChat(matchId: string, onChange: () => void): () => void {
  const onBc = (ev: MessageEvent) => {
    if (ev?.data?.matchId === matchId) onChange();
  };
  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel(AUCTION_MATCH_CHAT_BC);
    bc.addEventListener('message', onBc);
  } catch {
    /* ignore */
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === msgKey(matchId)) onChange();
  };
  const onCustom = () => {
    onChange();
  };
  window.addEventListener('storage', onStorage);
  const unsubscribe = subscribeToEvent(EVENT_TOPICS.AUCTION_MATCH_CHAT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    unsubscribe();
    if (bc) {
      bc.removeEventListener('message', onBc);
      bc.close();
    }
  };
}
