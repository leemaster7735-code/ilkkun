/**
 * Node `GET/PUT /api/mobile/listing-category-rules` — PC 등록비관리 ↔ 모바일 동기화.
 */

import { API_PATHS, LISTING_CATEGORY_KEYS, type CategoryListingRule, type ListingCategoryKey } from '@ilkkun/api';
import { adminNodeApiUrl } from '../api/adminNodeApi';
import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';
import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';
import { defaultCategoryRules } from '../listingDuration/listingDurationStore';

function headersForPublicGet(): HeadersInit {
  return {
    Accept: 'application/json',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  };
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

function normalizeRulesFromApi(raw: unknown): Record<ListingCategoryKey, CategoryListingRule> | null {
  if (!raw || typeof raw !== 'object') return null;
  const rulesIn = (raw as { rules?: unknown }).rules ?? raw;
  if (!rulesIn || typeof rulesIn !== 'object') return null;
  const base = defaultCategoryRules();
  for (const k of LISTING_CATEGORY_KEYS) {
    const row = (rulesIn as Record<string, unknown>)[k];
    if (!row || typeof row !== 'object') continue;
    const maxDays = (row as { maxDays?: unknown }).maxDays;
    const feeWon = (row as { feeWon?: unknown }).feeWon;
    if (typeof maxDays === 'number' && Number.isFinite(maxDays)) {
      base[k] = { ...base[k], maxDays: Math.min(365, Math.max(1, Math.floor(maxDays))) };
    }
    if (typeof feeWon === 'number' && Number.isFinite(feeWon)) {
      base[k] = { ...base[k], feeWon: Math.max(0, Math.floor(feeWon)) };
    }
  }
  return base;
}

export type ListingCategoryRulesSaveResult =
  | { ok: true; rules: Record<ListingCategoryKey, CategoryListingRule>; updatedAtMs?: number }
  | { ok: false; status?: number; message: string };

async function getJsonFromRes(res: Response): Promise<Record<ListingCategoryKey, CategoryListingRule> | null> {
  try {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = await res.json();
    return normalizeRulesFromApi(data);
  } catch {
    return null;
  }
}

export async function fetchListingCategoryRulesFromServer(
  signal?: AbortSignal,
): Promise<Record<ListingCategoryKey, CategoryListingRule> | null> {
  const url = withCacheBust(adminNodeApiUrl(API_PATHS.MOBILE_LISTING_CATEGORY_RULES));
  try {
    const res = await fetch(url, { method: 'GET', headers: headersForPublicGet(), signal, cache: 'no-store' });
    const rules = await getJsonFromRes(res);
    if (res.ok && rules) return rules;
    if (res.status === 503 && rules) return rules;
    return null;
  } catch {
    return null;
  }
}

async function putRulesUrl(
  url: string,
  headers: HeadersInit,
  rules: Record<ListingCategoryKey, CategoryListingRule>,
  signal?: AbortSignal,
): Promise<ListingCategoryRulesSaveResult> {
  const body = { rules, updatedAtMs: Date.now() };
  const res = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  let message = `HTTP ${res.status}`;
  try {
    const j = (await res.json()) as { message?: string; rules?: unknown };
    if (res.ok && j.rules) {
      const merged = normalizeRulesFromApi(j);
      if (merged) {
        return { ok: true, rules: merged, updatedAtMs: typeof j.updatedAtMs === 'number' ? j.updatedAtMs : undefined };
      }
      return { ok: true, rules };
    }
    if (j?.message) message = String(j.message);
  } catch {
    /* */
  }
  if (res.status === 404) {
    message += ' — Nginx에서 /api/mobile/listing-category-rules 가 Node로 가는지 확인하세요.';
  }
  if (res.status === 401) {
    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';
  }
  return { ok: false, status: res.status, message };
}

export async function saveListingCategoryRulesToServer(
  rules: Record<ListingCategoryKey, CategoryListingRule>,
  signal?: AbortSignal,
): Promise<ListingCategoryRulesSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  try {
    return await putRulesUrl(adminNodeApiUrl(API_PATHS.MOBILE_LISTING_CATEGORY_RULES), buildNodeAdminHeaders(), rules, signal);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
