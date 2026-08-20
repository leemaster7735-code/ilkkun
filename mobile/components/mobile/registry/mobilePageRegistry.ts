import { AppView } from '../../../types';

/**
 * 모바일 대시보드 메뉴/서브페이지 매핑.
 */
export type MobilePageKey =
  | 'recruit'
  | 'search'
  | 'daily'
  | 'alba'
  | 'storeTransfer'
  | 'closeout'
  | 'community'
  | 'settings';

export interface MobilePageDef {
  key: MobilePageKey;
  title: string;
  view: AppView;
}

/**
 * 모바일 대시보드 4×3 그리드와 1:1 대응되는 캐노니컬 페이지 정의.
 * - title 은 현재 대시보드/탑바에 노출되는 표준 한글이며, 구 명칭(`매장 양도양수`,
 *   `상가임대`, `폐업제품`, `진행내역`)은 `resolveMobilePageByTitle`에서 흡수한다.
 * - 새 페이지 추가/명칭 변경은 이 한 곳만 수정 — 서브페이지·광고 슬롯·관제는
 *   각 도메인 모듈(`pageAdSlotMap`, `server/index.mjs` 카테고리 매핑 등)이
 *   동일 캐노니컬을 참조한다.
 */
export const MOBILE_PAGES: MobilePageDef[] = [
  { key: 'recruit', title: '구인', view: AppView.MOBILE_JOB_POSTING },
  { key: 'search', title: '구직', view: AppView.MOBILE_JOB_POSTING },
  { key: 'daily', title: '일당', view: AppView.MOBILE_JOB_POSTING },
  { key: 'alba', title: '아르바이트', view: AppView.MOBILE_JOB_POSTING },
  { key: 'storeTransfer', title: '부동산', view: AppView.MOBILE_JOB_POSTING },
  { key: 'closeout', title: '상품판매', view: AppView.MOBILE_JOB_POSTING },
  { key: 'community', title: '커뮤니티', view: AppView.MOBILE_JOB_POSTING },
  { key: 'settings', title: '설정', view: AppView.MOBILE_SETTINGS },
];

/** 구 페이지명 → 캐노니컬 키 매핑 */
const LEGACY_TITLE_TO_KEY: Record<string, MobilePageKey> = {
  '매장 양도양수': 'storeTransfer',
  '매장양도양수': 'storeTransfer',
  '폐업제품': 'closeout',
  '실시간 제품 경매': 'closeout',
  '상점임대': 'storeTransfer',
  '상가임대': 'storeTransfer',
  '임대': 'storeTransfer',
  '점포임대': 'storeTransfer',
  '상점승계': 'storeTransfer',
};

export const resolveMobilePageByTitle = (title: string): MobilePageDef => {
  const t = String(title || '').trim();
  const direct = MOBILE_PAGES.find((p) => p.title === t);
  if (direct) return direct;
  const legacyKey = LEGACY_TITLE_TO_KEY[t];
  if (legacyKey) {
    const found = MOBILE_PAGES.find((p) => p.key === legacyKey);
    if (found) return found;
  }
  return MOBILE_PAGES[0];
};
