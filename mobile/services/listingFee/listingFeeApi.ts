/**
 * 등록비(카테고리 규칙) · 월정액 반영 결제 요약 — Node REST 연동용 얇은 레이어.
 * 부가세 10%는 공급가(feeWon) 기준 — 서버 미구현 시 `listingDurationStore` + `@ilkkun/api` 로 동일 계산.
 */

import {
  API_PATHS,
  LISTING_CATEGORY_KEYS,
  MATCH_FEE_CATEGORY_KEYS,
  listingVatWonFromSupply,
  type ListingCategoryKey,
  type MobileListingCategoryRulesPayload,
  type MobileListingPaymentPreviewPayload,
  type MobileMonthlyFlatPassStatusPayload,
} from '@ilkkun/api';
import { fetchPublicApiJson } from '../api/publicApiFetch';
import { httpClient } from '../api/httpClient';
import { applyServerMatchFeeRules } from '../payment/menuFeeConfig';
import {
  defaultCategoryRules,
  getCategoryListingRules,
  getListingFeeBreakdownForPageTitle,
  pageTitleToListingCategoryKey,
  setCategoryListingRulesFull,
} from '../listingDuration/listingDurationStore';

const DEFAULT_RULES_TTL_MS = 120_000;
const DEFAULT_PREVIEW_TTL_MS = 15_000;

/** GET /mobile/listing-category-rules 가 502 등으로 실패해도 TTL·다른 화면이 예외로 터지지 않도록 메모리만 안정화 */
function armRulesMemFromLocalStorageOrDefaults(reason: string) {
  try {
    const rules = getCategoryListingRules();
    rulesMem = { atMs: Date.now(), payload: { rules } };
    if (import.meta.env.DEV) {
      console.warn('[listing-category-rules]', reason, '— using localStorage / defaults (no crash)');
    }
  } catch (e) {
    const rules = defaultCategoryRules();
    rulesMem = { atMs: Date.now(), payload: { rules } };
    if (import.meta.env.DEV) {
      console.warn('[listing-category-rules]', reason, e, '— hard defaults');
    }
  }
}

let rulesMem: { atMs: number; payload: MobileListingCategoryRulesPayload } | null = null;
const previewMem = new Map<string, { atMs: number; payload: MobileListingPaymentPreviewPayload }>();

function clampDays(n: number): number {
  return Math.min(365, Math.max(1, Math.floor(Number(n) || 1)));
}

function clampFee(n: number): number {
  return Math.min(1_000_000_000, Math.max(0, Math.floor(Number(n) || 0)));
}

function parseRulesPayload(raw: unknown): MobileListingCategoryRulesPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const rulesIn = (raw as { rules?: unknown }).rules;
  if (!rulesIn || typeof rulesIn !== 'object') return null;
  const base = defaultCategoryRules();
  for (const k of LISTING_CATEGORY_KEYS) {
    const row = (rulesIn as Record<string, unknown>)[k];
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
  const updatedAtMs = (raw as { updatedAtMs?: unknown }).updatedAtMs;
  const out: MobileListingCategoryRulesPayload = { rules: base };
  if (typeof updatedAtMs === 'number' && Number.isFinite(updatedAtMs)) {
    out.updatedAtMs = Math.floor(updatedAtMs);
  }
  return out;
}

function parsePreviewPayload(raw: unknown): MobileListingPaymentPreviewPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const categoryKey = o.categoryKey;
  if (typeof categoryKey !== 'string' || !(LISTING_CATEGORY_KEYS as readonly string[]).includes(categoryKey)) {
    return null;
  }
  const ck = categoryKey as ListingCategoryKey;
  const maxDays = typeof o.maxDays === 'number' && Number.isFinite(o.maxDays) ? clampDays(o.maxDays) : 7;
  const monthlyPassActive = o.monthlyPassActive === true;
  const feeExRaw =
    typeof o.feeExVatWon === 'number' && Number.isFinite(o.feeExVatWon)
      ? o.feeExVatWon
      : typeof o.baseFeeWon === 'number' && Number.isFinite(o.baseFeeWon)
        ? o.baseFeeWon
        : NaN;
  if (!Number.isFinite(feeExRaw)) return null;
  const feeExVatWon = clampFee(Number(feeExRaw));

  const hasFull =
    typeof o.displayVatWon === 'number' &&
    typeof o.chargeVatWon === 'number' &&
    typeof o.displayFeeWon === 'number' &&
    typeof o.chargeFeeWon === 'number' &&
    typeof o.vatWon === 'number' &&
    typeof o.feeTotalWon === 'number';

  if (hasFull) {
    return {
      categoryKey: ck,
      maxDays,
      feeExVatWon: clampFee(Number(o.feeExVatWon ?? feeExVatWon)),
      vatWon: clampFee(Number(o.vatWon)),
      feeTotalWon: clampFee(Number(o.feeTotalWon)),
      monthlyPassActive,
      displayFeeWon: clampFee(Number(o.displayFeeWon)),
      chargeFeeWon: clampFee(Number(o.chargeFeeWon)),
      displayVatWon: clampFee(Number(o.displayVatWon)),
      chargeVatWon: clampFee(Number(o.chargeVatWon)),
    };
  }

  const vatWon = monthlyPassActive ? 0 : listingVatWonFromSupply(feeExVatWon);
  const feeTotalWon = monthlyPassActive ? 0 : feeExVatWon + vatWon;
  return {
    categoryKey: ck,
    maxDays,
    feeExVatWon,
    vatWon,
    feeTotalWon,
    monthlyPassActive,
    displayFeeWon: feeTotalWon,
    chargeFeeWon: feeTotalWon,
    displayVatWon: vatWon,
    chargeVatWon: vatWon,
  };
}

export type ResolvedListingCharge = {
  categoryKey: ListingCategoryKey | null;
  feeExVatWon: number;
  vatWon: number;
  feeTotalWon: number;
  displayFeeWon: number;
  chargeFeeWon: number;
  displayVatWon: number;
  chargeVatWon: number;
  monthlyPassActive: boolean;
  maxDays: number;
  source: 'preview' | 'local';
};

function previewToResolved(p: MobileListingPaymentPreviewPayload, source: 'preview' | 'local'): ResolvedListingCharge {
  return {
    categoryKey: p.categoryKey,
    feeExVatWon: p.feeExVatWon,
    vatWon: p.vatWon,
    feeTotalWon: p.feeTotalWon,
    displayFeeWon: p.displayFeeWon,
    chargeFeeWon: p.chargeFeeWon,
    displayVatWon: p.displayVatWon,
    chargeVatWon: p.chargeVatWon,
    monthlyPassActive: p.monthlyPassActive,
    maxDays: p.maxDays,
    source,
  };
}

function localPreviewForCategory(cat: ListingCategoryKey, pageTitle: string | undefined): MobileListingPaymentPreviewPayload {
  const b = getListingFeeBreakdownForPageTitle(pageTitle);
  const ex = clampFee(b.feeExVatWon);
  const vat = listingVatWonFromSupply(ex);
  const total = ex + vat;
  return {
    categoryKey: cat,
    maxDays: b.maxDays,
    feeExVatWon: ex,
    vatWon: vat,
    feeTotalWon: total,
    monthlyPassActive: false,
    displayFeeWon: total,
    chargeFeeWon: total,
    displayVatWon: vat,
    chargeVatWon: vat,
  };
}

/**
 * 공개 GET — 성공 시 `listingDurationStore` 로컬 규칙을 덮어씀(오프라인 폴백용).
 * @returns 서버(또는 프록시)에서 유효 JSON을 받았으면 true
 */
export async function syncListingCategoryRulesFromServer(opts?: {
  force?: boolean;
  ttlMs?: number;
}): Promise<boolean> {
  try {
    const ttl = opts?.ttlMs ?? DEFAULT_RULES_TTL_MS;
    if (!opts?.force && rulesMem && Date.now() - rulesMem.atMs < ttl) {
      return true;
    }
    const raw = await fetchPublicApiJson<unknown>(API_PATHS.MOBILE_LISTING_CATEGORY_RULES);
    const parsed = parseRulesPayload(raw);
    if (!parsed) {
      armRulesMemFromLocalStorageOrDefaults('empty or invalid JSON');
      return false;
    }
    setCategoryListingRulesFull(parsed.rules);
    rulesMem = { atMs: Date.now(), payload: parsed };
    return true;
  } catch (e) {
    console.warn('[syncListingCategoryRulesFromServer] failed', e);
    armRulesMemFromLocalStorageOrDefaults('exception');
    return false;
  }
}

let matchFeeRulesMem: { atMs: number } | null = null;

/**
 * 공개 GET — 「모바일매칭비용」(건당매칭비용) 설정을 클라이언트 수수료표에 반영.
 * 매칭 신청 결제창이 `getMenuFee(menu).applyFee` 로 읽는 값의 출처가 된다.
 */
export async function syncMatchFeeRulesFromServer(opts?: {
  force?: boolean;
  ttlMs?: number;
}): Promise<boolean> {
  try {
    const ttl = opts?.ttlMs ?? DEFAULT_RULES_TTL_MS;
    if (!opts?.force && matchFeeRulesMem && Date.now() - matchFeeRulesMem.atMs < ttl) {
      return true;
    }
    const raw = await fetchPublicApiJson<unknown>(API_PATHS.MOBILE_MATCH_FEE_RULES);
    const rulesIn = (raw as { rules?: unknown } | null)?.rules;
    if (!rulesIn || typeof rulesIn !== 'object') return false;
    const rules: Record<string, { feeWon: number }> = {};
    for (const k of MATCH_FEE_CATEGORY_KEYS) {
      const row = (rulesIn as Record<string, unknown>)[k];
      const feeWon = (row as { feeWon?: unknown } | undefined)?.feeWon;
      rules[k] = { feeWon: typeof feeWon === 'number' && Number.isFinite(feeWon) ? clampFee(feeWon) : 0 };
    }
    applyServerMatchFeeRules(rules);
    matchFeeRulesMem = { atMs: Date.now() };
    return true;
  } catch (e) {
    console.warn('[syncMatchFeeRulesFromServer] failed', e);
    return false;
  }
}

/** 인증 GET — 월정액 활성 여부만 필요할 때(배지·설정 화면 등). */
export async function fetchMonthlyFlatPassStatusRemote(): Promise<MobileMonthlyFlatPassStatusPayload | null> {
  try {
    const j = await httpClient(API_PATHS.MOBILE_ME_MONTHLY_FLAT_PASS, {
      method: 'GET',
      retry: false,
    });
    if (!j || typeof j !== 'object') return null;
    const o = j as MobileMonthlyFlatPassStatusPayload;
    if (typeof o.active !== 'boolean') return null;
    return o;
  } catch {
    return null;
  }
}

export async function fetchListingPaymentPreviewRemote(
  categoryKey: ListingCategoryKey,
): Promise<MobileListingPaymentPreviewPayload | null> {
  const q = `?categoryKey=${encodeURIComponent(categoryKey)}`;
  try {
    const j = await httpClient(`${API_PATHS.MOBILE_ME_LISTING_PAYMENT_PREVIEW}${q}`, {
      method: 'GET',
      retry: false,
    });
    return parsePreviewPayload(j);
  } catch {
    return null;
  }
}

export function clearListingFeeCaches(): void {
  rulesMem = null;
  previewMem.clear();
}

/**
 * 신규 등록 1건 직전 — 서버 preview 우선, 실패 시 로컬 공급가+부가세 10%.
 * 월정액 유효 시 합계·부가세 차감 0(선납에 부가세 포함).
 */
export async function resolveListingChargeForNewPost(
  pageTitle: string | undefined,
  opts?: { previewTtlMs?: number; signal?: AbortSignal },
): Promise<ResolvedListingCharge> {
  const ttl = opts?.previewTtlMs ?? DEFAULT_PREVIEW_TTL_MS;
  const cat = pageTitleToListingCategoryKey(pageTitle);
  const localBr = getListingFeeBreakdownForPageTitle(pageTitle);
  if (!cat) {
    return {
      categoryKey: null,
      feeExVatWon: 0,
      vatWon: 0,
      feeTotalWon: 0,
      displayFeeWon: 0,
      chargeFeeWon: 0,
      displayVatWon: 0,
      chargeVatWon: 0,
      monthlyPassActive: false,
      maxDays: localBr.maxDays,
      source: 'local',
    };
  }
  if (opts?.signal?.aborted) {
    return previewToResolved(localPreviewForCategory(cat, pageTitle), 'local');
  }
  const hit = previewMem.get(cat);
  if (hit && Date.now() - hit.atMs < ttl) {
    return previewToResolved(hit.payload, 'preview');
  }
  const preview = await fetchListingPaymentPreviewRemote(cat);
  if (preview && preview.categoryKey === cat) {
    previewMem.set(cat, { atMs: Date.now(), payload: preview });
    return previewToResolved(preview, 'preview');
  }
  return previewToResolved(localPreviewForCategory(cat, pageTitle), 'local');
}
