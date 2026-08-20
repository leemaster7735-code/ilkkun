/**
 * 모바일 글 등록 — 페이지(카테고리)별 최대 노출 일수·건당 등록비(원)
 * PC 관리자(관리모드)와 동일 origin localStorage 공유 (모바일 앱과 키 동일).
 * REST 계약·키 상수는 `@ilkkun/api` — `mobile/docs/MOBILE_LISTING_FEE_MONTHLY_PASS_API.md` 참고.
 */

import {
  LISTING_CATEGORY_KEYS,
  LISTING_CATEGORY_RULES_LOCAL_STORAGE_KEY,
  listingVatWonFromSupply,
  type CategoryListingRule,
  type ListingCategoryKey,
} from '@ilkkun/api';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

const LEGACY_SINGLE_KEY = 'ilkkun_max_listing_duration_days_v1';
const STORAGE_KEY_V2 = LISTING_CATEGORY_RULES_LOCAL_STORAGE_KEY;
const CHANGE_EVENT = 'ilkkun-listing-duration-changed';

export const DEFAULT_MAX_LISTING_DURATION_DAYS = 7;

export { LISTING_CATEGORY_KEYS, type ListingCategoryKey, type CategoryListingRule };

export const DEFAULT_CATEGORY_RULE: CategoryListingRule = {
  maxDays: DEFAULT_MAX_LISTING_DURATION_DAYS,
  feeWon: 0,
};

function isClosureAuctionSubPageTitle(title: string): boolean {
  const t = String(title || '').trim();
  return (
    t === '상품판매' ||
    t === '상품경매' ||
    t === '폐업제품' ||
    t === '실시간 제품 경매' ||
    t === '폐업지원금'
  );
}

function clampDays(n: number): number {
  return Math.min(365, Math.max(1, Math.floor(Number(n) || 1)));
}

function clampFee(n: number): number {
  return Math.min(1_000_000_000, Math.max(0, Math.floor(Number(n) || 0)));
}

export function defaultCategoryRules(): Record<ListingCategoryKey, CategoryListingRule> {
  return {
    구인: { maxDays: 7, feeWon: 0 },
    구직: { maxDays: 7, feeWon: 0 },
    일당: { maxDays: 7, feeWon: 0 },
    아르바이트: { maxDays: 7, feeWon: 0 },
    부동산: { maxDays: 7, feeWon: 0 },
    상품판매: { maxDays: 7, feeWon: 0 },
    [ERRAND_CATEGORY_CANONICAL as ListingCategoryKey]: { maxDays: 7, feeWon: 0 },
  };
}

function parseRulesV2(raw: string | null): Record<ListingCategoryKey, CategoryListingRule> | null {
  if (raw == null || raw === '') return null;
  try {
    const j = JSON.parse(raw) as unknown;
    if (!j || typeof j !== 'object') return null;
    const base = defaultCategoryRules();
    for (const k of LISTING_CATEGORY_KEYS) {
      const row = (j as Record<string, unknown>)[k];
      if (row && typeof row === 'object') {
        const maxDays = (row as { maxDays?: unknown }).maxDays;
        const feeWon = (row as { feeWon?: unknown }).feeWon;
        if (typeof maxDays === 'number' && Number.isFinite(maxDays)) {
          base[k] = { ...base[k], maxDays: clampDays(maxDays) };
        }
        if (typeof feeWon === 'number' && Number.isFinite(feeWon)) {
          base[k] = { ...base[k], feeWon: clampFee(feeWon) };
        }
      }
    }
    const legacyAuction = (j as Record<string, unknown>)['상품경매'];
    if (legacyAuction && typeof legacyAuction === 'object') {
      const leg = legacyAuction as { maxDays?: unknown; feeWon?: unknown };
      if (typeof leg.maxDays === 'number' && Number.isFinite(leg.maxDays)) {
        base['상품판매'] = {
          ...base['상품판매'],
          maxDays: clampDays(Math.max(leg.maxDays, base['상품판매'].maxDays)),
        };
      }
      if (typeof leg.feeWon === 'number' && Number.isFinite(leg.feeWon)) {
        base['상품판매'] = { ...base['상품판매'], feeWon: clampFee(leg.feeWon) };
      }
    }
    return base;
  } catch {
    return null;
  }
}

function migrateFromLegacySingleDays(): Record<ListingCategoryKey, CategoryListingRule> | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LEGACY_SINGLE_KEY);
    if (raw == null || raw === '') return null;
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n)) return null;
    const days = clampDays(n);
    const base = defaultCategoryRules();
    for (const k of LISTING_CATEGORY_KEYS) {
      if (k === '상품판매') continue;
      base[k] = { ...base[k], maxDays: days };
    }
    return base;
  } catch {
    return null;
  }
}

export function getCategoryListingRules(): Record<ListingCategoryKey, CategoryListingRule> {
  if (typeof localStorage === 'undefined') return defaultCategoryRules();
  try {
    const parsed = parseRulesV2(localStorage.getItem(STORAGE_KEY_V2));
    if (parsed) return parsed;
    const migrated = migrateFromLegacySingleDays();
    if (migrated) {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    /* */
  }
  return defaultCategoryRules();
}

export function setCategoryListingRulesFull(next: Record<ListingCategoryKey, CategoryListingRule>): void {
  if (typeof localStorage === 'undefined') return;
  const cur = defaultCategoryRules();
  for (const k of LISTING_CATEGORY_KEYS) {
    const r = next[k];
    cur[k] = {
      maxDays: clampDays(r?.maxDays ?? cur[k].maxDays),
      feeWon: clampFee(r?.feeWon ?? cur[k].feeWon),
    };
  }
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(cur));
  } catch {
    /* quota */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function pageTitleToListingCategoryKey(pageTitle: string | undefined): ListingCategoryKey | null {
  const t = String(pageTitle || '').trim();
  if (!t) return null;
  if (t === '구인' || t === '구직' || t === '일당' || t === '아르바이트') return t;
  if (t === '부동산' || t === '매장 양도양수') return '부동산';
  if (t === '상점임대' || t === '상가임대' || t === '점포임대' || t === '상점승계') return '부동산';
  if (isClosureAuctionSubPageTitle(t)) return '상품판매';
  if (isErrandCategoryRow({ category: t })) return ERRAND_CATEGORY_CANONICAL as ListingCategoryKey;
  return null;
}

export function getListingRuleForPageTitle(pageTitle: string | undefined): CategoryListingRule {
  const key = pageTitleToListingCategoryKey(pageTitle);
  if (!key) return { ...DEFAULT_CATEGORY_RULE };
  return { ...getCategoryListingRules()[key] };
}

/** 건당 등록비 공급가(feeWon)·부가세 10%·포인트 차감 합계 */
export function getListingFeeBreakdownForPageTitle(pageTitle: string | undefined): {
  feeExVatWon: number;
  vatWon: number;
  totalWon: number;
  maxDays: number;
} {
  const rule = getListingRuleForPageTitle(pageTitle);
  const feeExVatWon = clampFee(rule.feeWon);
  const vatWon = listingVatWonFromSupply(feeExVatWon);
  return { feeExVatWon, vatWon, totalWon: feeExVatWon + vatWon, maxDays: rule.maxDays };
}

/** @deprecated */
export function getMaxListingDurationDays(): number {
  return getCategoryListingRules().구인.maxDays;
}

/** @deprecated */
export function setMaxListingDurationDays(days: number): void {
  const n = clampDays(days);
  const all = getCategoryListingRules();
  for (const k of LISTING_CATEGORY_KEYS) {
    if (k === '상품판매') continue;
    all[k] = { ...all[k], maxDays: n };
  }
  setCategoryListingRulesFull(all);
}

export function subscribeListingDuration(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
