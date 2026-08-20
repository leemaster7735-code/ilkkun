import { ERRAND_CATEGORY_CANONICAL } from './errandCanonical';

/**
 * Node `GET/PUT /api/mobile-page-notices` 의 `pages` 객체 **표준 키**
 * (`mobile/server/lib/pageNoticeUtils.mjs` 의 PAGE_NOTICE_PAGE_KEYS 와 동일해야 함 — 루트 `npm run verify:contracts`)
 * 홈 메뉴 운영자 상담 키는 `운영채팅` (구 DB 키 `채팅` 은 LEGACY_TO_CANON).
 *
 * 모바일 앱 내부 저장 키와 다를 수 있음 → 파싱은 `pageNoticeStore.canonicalNoticePageKeyFromApi`.
 * `심부름` 키는 `contract/errandCanonical` 의 `ERRAND_CATEGORY_CANONICAL` 과 동일합니다.
 */
export const PAGE_NOTICE_SERVER_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '매칭내역',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
  '맛대맛',
  '커뮤니티',
  '운영채팅',
] as const;

export type PageNoticeServerKey = (typeof PAGE_NOTICE_SERVER_KEYS)[number];
