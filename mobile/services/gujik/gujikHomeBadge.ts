import { registerMenuHomeBadgeProvider } from '../menuIsolation/menuHomeBadgeRegistry';

/** 홈 메뉴 구직 타일 — 카운트는 서버/DB. 클라이언트 캐시 합산 없음 */
registerMenuHomeBadgeProvider({
  menuId: 'gujik',
  menuLabel: '구직',
  count() {
    return 0;
  },
});
