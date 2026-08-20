/**
 * Node `GET/PUT /api/mobile/match-fee-rules` — PC 「모바일매칭비용」 ↔ 모바일 동기화.
 * 등록비(`listingCategoryRulesApi.ts`) 와 같은 방식이며 매칭이 있는 5개 메뉴만 다룹니다.
 */

import {
  API_PATHS,
  MATCH_FEE_CATEGORY_KEYS,
  type CategoryMatchFeeRule,
  type MatchFeeCategoryKey,
} from '@ilkkun/api';
import { adminNodeApiUrl } from '../api/adminNodeApi';
import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';
import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';

export type MatchFeeRules = Record<MatchFeeCategoryKey, CategoryMatchFeeRule>;

export function defaultMatchFeeRules(): MatchFeeRules {
  const out = {} as MatchFeeRules;
  for (const k of MATCH_FEE_CATEGORY_KEYS) out[k] = { feeWon: 0 };
  return out;
}

/**
 * 저장 결과 — `ok` 로 성공/실패를 구분한다.
 * 이 저장소 tsconfig 는 `strictNullChecks` 가 꺼져 판별 유니온 좁히기가 동작하지 않아
 * 성공·실패 필드를 한 타입에 옵셔널로 모아 둔다.
 */
export type MatchFeeRulesSaveResult = {
  ok: boolean;
  rules?: MatchFeeRules;
  updatedAtMs?: number;
  status?: number;
  message?: string;
};

function normalizeRulesFromApi(raw: unknown): MatchFeeRules | null {
  if (!raw || typeof raw !== 'object') return null;
  const rulesIn = (raw as { rules?: unknown }).rules ?? raw;
  if (!rulesIn || typeof rulesIn !== 'object') return null;
  const base = defaultMatchFeeRules();
  for (const k of MATCH_FEE_CATEGORY_KEYS) {
    const row = (rulesIn as Record<string, unknown>)[k];
    if (!row || typeof row !== 'object') continue;
    const feeWon = (row as { feeWon?: unknown }).feeWon;
    if (typeof feeWon === 'number' && Number.isFinite(feeWon)) {
      base[k] = { feeWon: Math.max(0, Math.floor(feeWon)) };
    }
  }
  return base;
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

export async function fetchMatchFeeRulesFromServer(signal?: AbortSignal): Promise<MatchFeeRules | null> {
  try {
    const res = await fetch(withCacheBust(adminNodeApiUrl(API_PATHS.MOBILE_MATCH_FEE_RULES)), {
      method: 'GET',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-store', Pragma: 'no-cache' },
      cache: 'no-store',
      signal,
    });
    if (!res.ok) return null;
    return normalizeRulesFromApi(await res.json());
  } catch {
    return null;
  }
}

export async function saveMatchFeeRulesToServer(
  rules: MatchFeeRules,
  signal?: AbortSignal,
): Promise<MatchFeeRulesSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  try {
    const res = await fetch(adminNodeApiUrl(API_PATHS.MOBILE_MATCH_FEE_RULES), {
      method: 'PUT',
      headers: {
        ...buildNodeAdminHeaders(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ rules, updatedAtMs: Date.now() }),
      signal,
    });
    let message = `HTTP ${res.status}`;
    try {
      const j = (await res.json()) as { message?: string; rules?: unknown; updatedAtMs?: number };
      if (res.ok && j.rules) {
        const merged = normalizeRulesFromApi(j);
        return {
          ok: true,
          rules: merged || rules,
          updatedAtMs: typeof j.updatedAtMs === 'number' ? j.updatedAtMs : undefined,
        };
      }
      if (j?.message) message = String(j.message);
    } catch {
      /* JSON 아님 — 상태 코드 메시지 유지 */
    }
    if (res.status === 404) {
      message += ' — Nginx에서 /api/mobile/match-fee-rules 가 Node로 가는지 확인하세요.';
    }
    if (res.status === 401) {
      message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';
    }
    return { ok: false, status: res.status, message };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/** 관리자 정산 — 수수료 결제·환급 목록/집계 */
export type FeeChargesResult = {
  rows: Array<{
    id: string;
    kind: 'listing' | 'match';
    menuKey: string;
    loginId: string;
    targetId: string;
    originId?: string;
    supplyWon: number;
    vatWon: number;
    totalWon: number;
    status: 'paid' | 'consumed' | 'refunded';
    paidAtMs: number;
    refundedAtMs?: number;
  }>;
  summary: Array<{
    kind: 'listing' | 'match';
    menuKey: string;
    paidCount: number;
    supplyWon: number;
    vatWon: number;
    totalWon: number;
    refundedCount: number;
    refundedWon: number;
    netWon: number;
  }>;
  tableReady?: boolean;
};

export async function fetchFeeCharges(
  params: { from?: string; to?: string; kind?: 'listing' | 'match'; menuKey?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<FeeChargesResult> {
  const empty: FeeChargesResult = { rows: [], summary: [], tableReady: false };
  if (!isMemberSignupApiEnabled()) return empty;
  const qs = new URLSearchParams();
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.kind) qs.set('kind', params.kind);
  if (params.menuKey) qs.set('menuKey', params.menuKey);
  if (params.limit) qs.set('limit', String(params.limit));
  const url = `${adminNodeApiUrl(API_PATHS.ADMIN_FEE_CHARGES)}${qs.size ? `?${qs.toString()}` : ''}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { ...buildNodeAdminHeaders(), Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    if (!res.ok) return empty;
    const j = (await res.json()) as FeeChargesResult;
    return {
      rows: Array.isArray(j?.rows) ? j.rows : [],
      summary: Array.isArray(j?.summary) ? j.summary : [],
      tableReady: j?.tableReady !== false,
    };
  } catch {
    return empty;
  }
}
