import { registerMenuHomeBadgeProvider } from '../menuIsolation/menuHomeBadgeRegistry';

/** 홈 메뉴 일당 타일 — 카운트는 서버/DB. 클라이언트 캐시 합산 없음 */
registerMenuHomeBadgeProvider({
  menuId: 'daily',
  menuLabel: '일당',
  count() {
    return 0;
  },
});
