import { isClosureAuctionSubPageTitle } from '../../utils/closureAuctionPage';
import { OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  errandKeywordsInNormalizedCompact,
  isErrandCategoryRow,
} from '@ilkkun/errand-rules';

/** PC 관리자·API와 동일 키 (`mobile-page-banners.json`) */
export const PAGE_AD_SLOT_KEYS = [
  'recruit',
  'search',
  'daily',
  'alba',
  'match',
  'storeTransfer',
  'closeout',
  'community',
  'chat',
  'errand',
] as const;

export type PageAdSlotKey = (typeof PAGE_AD_SLOT_KEYS)[number];

const SET = new Set<string>(PAGE_AD_SLOT_KEYS);

export function isPageAdSlotKey(k: string): k is PageAdSlotKey {
  return SET.has(k);
}

/**
 * PC 관리자·이관 DB·JSON에 남은 `pages` 키 표기 차이 → 표준 슬롯 키.
 * 서버 `canonicalPageBannerKey` 와 동일해야 상품경매(closeout) 등 레거시 키가 클라에서도 매칭된다.
 */
export function canonicalPageBannerSlotKey(raw: string): PageAdSlotKey | null {
  const k = String(raw ?? '').trim();
  if (!k) return null;
  const lower = k.toLowerCase().replace(/-/g, '_');

  const aliasToSlot = new Map<string, PageAdSlotKey>([
    ['closeout', 'closeout'],
    ['close_out', 'closeout'],
    ['closeoutauction', 'closeout'],
    ['auction', 'closeout'],
    ['productauction', 'closeout'],
    ['상품경매', 'closeout'],
    ['폐업제품', 'closeout'],
    ['구인', 'recruit'],
    ['구직', 'search'],
    ['일당', 'daily'],
    ['아르바이트', 'alba'],
    ['알바', 'alba'],
    ['진행내역', 'match'],
    ['매칭내역', 'match'],
    ['부동산', 'storeTransfer'],
    ['storetransfer', 'storeTransfer'],
    ['store_transfer', 'storeTransfer'],
    ['storeregistry', 'storeTransfer'],
    ['매장양도양수', 'storeTransfer'],
    ['점포임대', 'storeTransfer'],
    ['상점임대', 'storeTransfer'],
    ['상가임대', 'storeTransfer'],
    ['lease', 'storeTransfer'],
    ['임대', 'storeTransfer'],
    ['커뮤니티', 'community'],
    [OPERATOR_CHAT_PAGE_TITLE_LEGACY, 'chat'],
    [OPERATOR_CHAT_PAGE_TITLE, 'chat'],
    [ERRAND_CATEGORY_CANONICAL, 'errand'],
    [ERRAND_SUBPAGE_OR_LIST_CONTEXT, 'errand'],
  ]);

  const compactNoSpace = k.replace(/\s+/g, '');
  const mapped =
    aliasToSlot.get(lower) ??
    aliasToSlot.get(k) ??
    aliasToSlot.get(compactNoSpace) ??
    aliasToSlot.get(compactNoSpace.toLowerCase().replace(/-/g, '_'));
  if (mapped) return mapped;

  if (isPageAdSlotKey(k)) return k;

  const hit = PAGE_AD_SLOT_KEYS.find((x) => x.toLowerCase() === k.toLowerCase());
  if (hit) return hit;

  if (k === 'closeOut') return 'closeout';

  return null;
}

/**
 * SubPageView `title` 등 앱 내 제목 → 페이지 광고 슬롯 키
 */
export function subPageTitleToPageAdSlot(title: string): PageAdSlotKey | null {
  const t = String(title || '')
    .replace(/\u00a0/g, ' ')
    .trim();
  const compact = t.replace(/\s+/g, '').replace(/[()[\]{}]/g, '').toLowerCase();
  if (isPageAdSlotKey(compact)) return compact;
  /** 상품경매·레거시 제목 — 헤더 문자열이 바뀌어도 슬롯은 closeout 고정 */
  if (isClosureAuctionSubPageTitle(t)) return 'closeout';
  if (t === '구인') return 'recruit';
  if (t === '구직') return 'search';
  if (t === '일당') return 'daily';
  if (t === '아르바이트') return 'alba';
  if (t === '진행내역' || t === '매칭내역' || t === '이용 내역') return 'match';
  if (t === '부동산' || t === '매장 양도양수') return 'storeTransfer';
  if (t === '상점임대' || t === '점포임대' || t === '상가임대') return 'storeTransfer';
  if (t === '커뮤니티') return 'community';
  if (t === OPERATOR_CHAT_PAGE_TITLE || t === OPERATOR_CHAT_PAGE_TITLE_LEGACY) return 'chat';
  if (isErrandCategoryRow({ category: t })) return 'errand';
  // 제목 변형/복합 문구 대응 (예: "구인게시판", "점포 임대", "폐업제품경매")
  if (compact.includes('구인')) return 'recruit';
  if (compact.includes('구직')) return 'search';
  if (compact.includes('일당')) return 'daily';
  if (compact.includes('아르바이트') || compact.includes('알바')) return 'alba';
  if (compact.includes('진행내역') || compact.includes('매칭')) return 'match';
  if (compact.includes('부동산') || compact.includes('양도양수')) return 'storeTransfer';
  /** '경매' 단독은 진행내역·타 메뉴와 혼동되므로 폐업/상품 맥락만 closeout */
  if (compact.includes('폐업') || compact.includes('상품경매')) return 'closeout';
  if (compact.includes('경매') && (compact.includes('상품') || compact.includes('폐업') || compact.includes('제품')))
    return 'closeout';
  if (compact.includes('상점임대') || compact.includes('점포임대') || compact.includes('상가임대')) return 'storeTransfer';
  if (compact.includes('임대')) return 'storeTransfer';
  if (compact.includes('커뮤니티')) return 'community';
  /** 홈 메뉴 운영채팅만 — `구인 매칭 채팅` 등 메뉴 페이지 제목은 여기로 보내지 않음 */
  if (
    compact === OPERATOR_CHAT_PAGE_TITLE ||
    compact === '채팅상담' ||
    compact === '운영채팅상담'
  ) {
    return 'chat';
  }
  if (errandKeywordsInNormalizedCompact(compact)) return 'errand';
  return null;
}
