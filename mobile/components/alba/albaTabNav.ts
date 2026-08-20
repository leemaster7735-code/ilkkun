/** 아르바이트 페이지 탭 ID */
export type AlbaTabId = 'list' | 'match' | 'chat';

/** 아르바이트 페이지 탭 순서 — 스와이프·탭바 공통 */
export const ALBA_TAB_ORDER: readonly AlbaTabId[] = ['list', 'match', 'chat'];

export function albaTabIndex(tab: AlbaTabId): number {
  const i = ALBA_TAB_ORDER.indexOf(tab);
  return i >= 0 ? i : 0;
}

export function albaTabByOffset(tab: AlbaTabId, delta: number): AlbaTabId {
  const next = albaTabIndex(tab) + delta;
  const clamped = Math.max(0, Math.min(ALBA_TAB_ORDER.length - 1, next));
  return ALBA_TAB_ORDER[clamped];
}

/** 가로 트랙(300%) 내 패널 위치 — translateX */
export function albaTabTrackTranslateClass(tab: AlbaTabId): string {
  switch (tab) {
    case 'match':
      return '-translate-x-1/3';
    case 'chat':
      return '-translate-x-2/3';
    default:
      return 'translate-x-0';
  }
}
