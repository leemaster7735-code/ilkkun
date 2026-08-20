/**
 * 모바일 「결재관리」·포인트·무통장·카드 정산 합계 — PC 관리자 일꾼정산 상단
 *
 * Node `mobile/server/index.mjs` 등에서 아래 중 하나를 구현하면 됩니다.
 * 인증·베이스 URL: `memberSignupApi` 와 동일 (`VITE_ADMIN_API_BASE_URL`, `VITE_ADMIN_API_BEARER`)
 *
 * 권장 엔드포인트 (우선 시도):
 *   GET /api/admin/payment-settlement-totals
 *
 * 응답 JSON 예시:
 *   {
 *     "bankTransferTotalWon": 1200000,
 *     "pointDepositTotalWon": 350000,
 *     "cardPaymentTotalWon": 890000
 *   }
 *
 * - `pointDepositTotalWon`: 앱 결재관리에서 충전·적립된 포인트(원화 환산) 합계 등
 * - 필드 생략 시 클라이언트는 무통장만 로컬 저장 합계로 보완합니다.
 * - `data` 래핑, snake_case 필드명 지원
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

async function adminFetchJson(path: string, init?: RequestInit): Promise<unknown> {
  const base = getMemberAdminApiBase();
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  return (await res.json()) as unknown;
}

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function pickRecord(root: Record<string, unknown>): Record<string, unknown> {
  const data = root.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  const totals = root.totals;
  if (totals && typeof totals === 'object' && !Array.isArray(totals)) return totals as Record<string, unknown>;
  return root;
}

export type PaymentSettlementTotals = {
  bankTransferTotalWon?: number;
  pointDepositTotalWon?: number;
  cardPaymentTotalWon?: number;
};

export function parsePaymentSettlementTotals(json: unknown): PaymentSettlementTotals {
  if (!json || typeof json !== 'object') return {};
  const o = pickRecord(json as Record<string, unknown>);
  return {
    bankTransferTotalWon: num(
      o.bankTransferTotalWon ??
        o.bank_transfer_total_won ??
        o.bankTotalWon ??
        o.bank_transfer_sum ??
        o.cashDepositTotalWon,
    ),
    pointDepositTotalWon: num(
      o.pointDepositTotalWon ??
        o.point_deposit_total_won ??
        o.pointTotalWon ??
        o.point_payment_total_won ??
        o.paymentPointTotalWon ??
        o.pointRechargeTotalWon,
    ),
    cardPaymentTotalWon: num(
      o.cardPaymentTotalWon ??
        o.card_payment_total_won ??
        o.cardTotalWon ??
        o.cardSettlementTotalWon,
    ),
  };
}

const CANDIDATE_PATHS = [
  '/api/admin/payment-settlement-totals',
  '/api/admin/payments/settlement-summary',
  '/api/admin/settlement/payment-totals',
];

export function isPaymentSettlementAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

/** 첫 성공 응답을 파싱합니다. 모두 실패 시 `{}`. */
export async function fetchPaymentSettlementTotals(signal?: AbortSignal): Promise<PaymentSettlementTotals> {
  if (!isPaymentSettlementAdminApiEnabled()) return {};
  for (const path of CANDIDATE_PATHS) {
    try {
      const json = await adminFetchJson(path, { method: 'GET', signal });
      return parsePaymentSettlementTotals(json);
    } catch {
      /* try next */
    }
  }
  return {};
}
