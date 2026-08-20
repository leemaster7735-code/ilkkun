export type MenuThreeTabId = 'list' | 'match' | 'chat';

export const MENU_THREE_TAB_ORDER: readonly MenuThreeTabId[] = ['list', 'match', 'chat'];

export function menuThreeTabIndex(tab: MenuThreeTabId): number {
  const i = MENU_THREE_TAB_ORDER.indexOf(tab);
  return i >= 0 ? i : 0;
}

export function menuThreeTabByOffset(tab: MenuThreeTabId, delta: number): MenuThreeTabId {
  const next = menuThreeTabIndex(tab) + delta;
  const clamped = Math.max(0, Math.min(MENU_THREE_TAB_ORDER.length - 1, next));
  return MENU_THREE_TAB_ORDER[clamped];
}
