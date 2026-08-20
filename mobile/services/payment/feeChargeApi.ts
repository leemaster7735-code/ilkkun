/**
 * 등록비·매칭비 **서버 결제** 클라이언트 (메뉴 중립 플랫폼 계층).
 *
 * 금액은 서버가 PC 관리자 설정(등록비관리 / 모바일매칭비용)에서 계산하며,
 * 클라이언트는 견적을 받아 결제창에 보여주고 [결제] 시 서버에 차감을 요청한다.
 * 등록·매칭 신청 API 는 이 결제 기록이 없으면 402 로 거절한다.
 *
 * 멱등: 서버가 `(종류, 메뉴, 대상 id, 회원)` 으로 1회만 차감하므로 더블탭도 안전하다.
 */
import type { FeeChargeKind, MobileFeeChargeRecord, MobileFeeQuotePayload } from '@ilkkun/api';
import { API_PATHS } from '@ilkkun/api';

import { getApiBaseUrl } from '../api/apiConfig';
import { getStoredAccessToken, notifyAuthSessionStale } from '../api/authToken';
import { savePointBalance } from './paymentClientStore';

export type FeeChargeTarget = {
  kind: FeeChargeKind;
  /** 카테고리 키(구인·구직·일당·아르바이트·부동산·상품판매·심부름) */
  menuKey: string;
  /** 등록비: 새 글 id / 매칭비: 매칭내역(MH) id */
  targetId: string;
  /** 매칭비 필수 — 원글 id */
  originId?: string;
};

/**
 * 결제 결과 — `ok` 로 성공/실패를 구분한다.
 *
 * 저장소 tsconfig 는 `strictNullChecks` 가 꺼져 있어 판별 유니온 좁히기가 동작하지 않으므로
 * 실패·성공 필드를 한 타입에 모아 옵셔널로 둔다(호출부에서 `if (!res.ok)` 후 `res.message` 사용).
 */
export type FeeChargeResult = {
  ok: boolean;
  /** 실패 사유 코드 — INSUFFICIENT_POINT·UNAUTHORIZED 등 */
  code?: string;
  message?: string;
  quote?: MobileFeeQuotePayload;
  charge?: MobileFeeChargeRecord | null;
  balanceWon?: number;
  /** 관리자 요금이 0원이라 결제 없이 통과 */
  free?: boolean;
  /** 이미 결제된 건 재사용 */
  reused?: boolean;
};

function apiBase(): string {
  return getApiBaseUrl().replace(/\/$/, '');
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: 'application/json' };
}

/** 결제창 표시용 견적. 로그인 세션이 없거나 서버 미배포면 null */
export async function fetchFeeQuote(
  target: FeeChargeTarget,
  signal?: AbortSignal,
): Promise<MobileFeeQuotePayload | null> {
  const token = getStoredAccessToken();
  if (!token) return null;
  const qs = new URLSearchParams({ kind: target.kind, menuKey: target.menuKey });
  if (target.targetId) qs.set('targetId', target.targetId);
  if (target.originId) qs.set('originId', target.originId);
  try {
    const r = await fetch(`${apiBase()}${API_PATHS.MOBILE_ME_FEE_QUOTE}?${qs.toString()}`, {
      headers: authHeaders(token),
      cache: 'no-store',
      signal,
    });
    if (r.status === 401) {
      notifyAuthSessionStale();
      return null;
    }
    if (!r.ok) return null;
    const j = (await r.json()) as MobileFeeQuotePayload;
    if (typeof j?.totalWon !== 'number') return null;
    if (typeof j.balanceWon === 'number') savePointBalance(Math.max(0, Math.floor(j.balanceWon)));
    return j;
  } catch {
    return null;
  }
}

/** [결제] 확정 — 포인트 차감 + 서버 결제 기록 생성 */
export async function payFeeCharge(target: FeeChargeTarget): Promise<FeeChargeResult> {
  const token = getStoredAccessToken();
  if (!token) {
    return { ok: false, code: 'UNAUTHORIZED', message: '앱 로그인이 필요합니다.' };
  }
  try {
    const r = await fetch(`${apiBase()}${API_PATHS.MOBILE_ME_FEE_CHARGE}`, {
      method: 'POST',
      headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: target.kind,
        menuKey: target.menuKey,
        targetId: target.targetId,
        ...(target.originId ? { originId: target.originId } : {}),
      }),
    });
    const j = (await r.json().catch(() => ({}))) as {
      ok?: boolean;
      charge?: MobileFeeChargeRecord | null;
      balanceWon?: number;
      free?: boolean;
      reused?: boolean;
      code?: string;
      message?: string;
      quote?: MobileFeeQuotePayload;
    };
    if (r.status === 401) {
      notifyAuthSessionStale();
      return { ok: false, code: 'UNAUTHORIZED', message: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.' };
    }
    if (!r.ok || j?.ok !== true) {
      return {
        ok: false,
        code: String(j?.code || `HTTP_${r.status}`),
        message: String(j?.message || '결제에 실패했습니다.'),
        ...(j?.quote ? { quote: j.quote } : {}),
      };
    }
    if (typeof j.balanceWon === 'number') savePointBalance(Math.max(0, Math.floor(j.balanceWon)));
    return {
      ok: true,
      charge: j.charge ?? null,
      balanceWon: Math.max(0, Math.floor(Number(j.balanceWon) || 0)),
      ...(j.free ? { free: true } : {}),
      ...(j.reused ? { reused: true } : {}),
    };
  } catch (e) {
    return {
      ok: false,
      code: 'NETWORK',
      message: e instanceof Error ? e.message : '네트워크 오류로 결제하지 못했습니다.',
    };
  }
}

/**
 * 등록·매칭 API 응답이 402(결제 필요)인지 판별 — 결제창을 다시 띄우는 데 사용.
 */
export function isFeeRequiredError(e: unknown): boolean {
  const anyErr = e as { status?: number; code?: string; message?: string } | null;
  if (!anyErr) return false;
  if (anyErr.status === 402) return true;
  const code = String(anyErr.code || '');
  if (code === 'LISTING_FEE_REQUIRED' || code === 'MATCH_FEE_REQUIRED') return true;
  return /LISTING_FEE_REQUIRED|MATCH_FEE_REQUIRED|결제가 필요/.test(String(anyErr.message || ''));
}
