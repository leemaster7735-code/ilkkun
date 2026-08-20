import { registerMenuHomeBadgeProvider } from '../menuIsolation/menuHomeBadgeRegistry';

/** 홈 메뉴 아르바이트 타일 — 카운트는 서버/DB. 클라이언트 캐시 합산 없음 */
registerMenuHomeBadgeProvider({
  menuId: 'alba',
  menuLabel: '아르바이트',
  count() {
    return 0;
  },
});
