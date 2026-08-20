/**
 * 메뉴 매칭 채팅 — 자기 등록(self-register) 레지스트리.
 * 앱 셸은 개별 ChatStore 를 import 하지 않고 이 API 만 사용한다.
 */
import type { TradeRoomMeta } from '../chat/tradeChatStore';

export type MenuTradeChatProvider = {
  menuId: string;
  listTradeRoomsForUser: (userId: string, ownedListingIds: string[]) => TradeRoomMeta[];
};

const providers: MenuTradeChatProvider[] = [];

export function registerMenuTradeChatProvider(provider: MenuTradeChatProvider): void {
  const id = String(provider.menuId || '').trim();
  if (!id) return;
  if (providers.some((p) => p.menuId === id)) return;
  providers.push(provider);
}

export function getRegisteredMenuTradeChatProviders(): readonly MenuTradeChatProvider[] {
  return providers;
}

export function listRegisteredMenuTradeRoomsForUser(
  userId: string,
  ownedListingIds: string[],
): TradeRoomMeta[] {
  const seen = new Set<string>();
  const out: TradeRoomMeta[] = [];
  for (const provider of providers) {
    for (const meta of provider.listTradeRoomsForUser(userId, ownedListingIds)) {
      const key = String(meta.roomKey || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(meta);
    }
  }
  return out;
}
