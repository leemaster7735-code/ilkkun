import { registerMenuHomeBadgeProvider } from '../menuIsolation/menuHomeBadgeRegistry';

/** 홈 메뉴 상품판매 타일 — 카운트는 서버/DB. 클라이언트 캐시 합산 없음 */
registerMenuHomeBadgeProvider({
  menuId: 'auction',
  menuLabel: '상품판매',
  count() {
    return 0;
  },
});
