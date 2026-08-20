/** 일당 페이지 탭 ID */
export type DailyTabId = 'list' | 'match' | 'chat';

/** 일당 페이지 탭 순서 — 스와이프·탭바 공통 */
export const DAILY_TAB_ORDER: readonly DailyTabId[] = ['list', 'match', 'chat'];

export function dailyTabIndex(tab: DailyTabId): number {
  const i = DAILY_TAB_ORDER.indexOf(tab);
  return i >= 0 ? i : 0;
}

export function dailyTabByOffset(tab: DailyTabId, delta: number): DailyTabId {
  const next = dailyTabIndex(tab) + delta;
  const clamped = Math.max(0, Math.min(DAILY_TAB_ORDER.length - 1, next));
  return DAILY_TAB_ORDER[clamped];
}

/** 가로 트랙(300%) 내 패널 위치 — translateX */
export function dailyTabTrackTranslateClass(tab: DailyTabId): string {
  switch (tab) {
    case 'match':
      return '-translate-x-1/3';
    case 'chat':
      return '-translate-x-2/3';
    default:
      return 'translate-x-0';
  }
}
