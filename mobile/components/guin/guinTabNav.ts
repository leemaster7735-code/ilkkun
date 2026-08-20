/** 구인 페이지 탭 ID */
export type GuinTabId = 'list' | 'match' | 'chat';

/** 구인 페이지 탭 순서 — 스와이프·탭바 공통 */
export const GUIN_TAB_ORDER: readonly GuinTabId[] = ['list', 'match', 'chat'];

export function guinTabIndex(tab: GuinTabId): number {
  const i = GUIN_TAB_ORDER.indexOf(tab);
  return i >= 0 ? i : 0;
}

export function guinTabByOffset(tab: GuinTabId, delta: number): GuinTabId {
  const next = guinTabIndex(tab) + delta;
  const clamped = Math.max(0, Math.min(GUIN_TAB_ORDER.length - 1, next));
  return GUIN_TAB_ORDER[clamped];
}

/** 가로 트랙(300%) 내 패널 위치 — translateX */
export function guinTabTrackTranslateClass(tab: GuinTabId): string {
  switch (tab) {
    case 'match':
      return '-translate-x-1/3';
    case 'chat':
      return '-translate-x-2/3';
    default:
      return 'translate-x-0';
  }
}
