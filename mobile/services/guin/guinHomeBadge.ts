import { registerMenuHomeBadgeProvider } from '../menuIsolation/menuHomeBadgeRegistry';

/** 홈 메뉴 구인 타일 — 카운트 배지 비표시 */
registerMenuHomeBadgeProvider({
  menuId: 'guin',
  menuLabel: '구인',
  count() {
    return 0;
  },
});
