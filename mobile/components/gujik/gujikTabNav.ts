/** 구직 페이지 탭 ID */
export type GujikTabId = 'list' | 'match' | 'chat';

/** 구직 페이지 탭 순서 — 스와이프·탭바 공통 */
export const GUJIK_TAB_ORDER: readonly GujikTabId[] = ['list', 'match', 'chat'];

export function gujikTabIndex(tab: GujikTabId): number {
  const i = GUJIK_TAB_ORDER.indexOf(tab);
  return i >= 0 ? i : 0;
}

export function gujikTabByOffset(tab: GujikTabId, delta: number): GujikTabId {
  const next = gujikTabIndex(tab) + delta;
  const clamped = Math.max(0, Math.min(GUJIK_TAB_ORDER.length - 1, next));
  return GUJIK_TAB_ORDER[clamped];
}

/** 가로 트랙(300%) 내 패널 위치 — translateX */
export function gujikTabTrackTranslateClass(tab: GujikTabId): string {
  switch (tab) {
    case 'match':
      return '-translate-x-1/3';
    case 'chat':
      return '-translate-x-2/3';
    default:
      return 'translate-x-0';
  }
}
