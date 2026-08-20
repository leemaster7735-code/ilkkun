/**
 * 현재 화면에 열려 있는 Trade/운영관리자 채팅방.
 * 해당 방을 보고 있을 때만 푸시·알림음을 억제한다.
 */
let activeViewingTradeRoomKey: string | null = null;

export function setActiveViewingTradeRoomKey(roomKey: string | null): void {
  const next = String(roomKey || '').trim() || null;
  activeViewingTradeRoomKey = next;
}

export function getActiveViewingTradeRoomKey(): string | null {
  return activeViewingTradeRoomKey;
}

/** 앱이 보이고 해당 채팅방을 보고 있으면 true → 알림 생략 */
export function shouldSuppressChatNotifyForRoom(roomKey?: string | null): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }
  const active = activeViewingTradeRoomKey;
  if (!active) return false;
  const rk = String(roomKey || '').trim();
  // roomKey 없으면 억제하지 않음(호출측이 방 키를 넘기는 것이 SSOT)
  if (!rk) return false;
  return rk === active;
}
