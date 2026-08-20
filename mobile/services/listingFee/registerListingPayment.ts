/**
 * 구인·구직·일당·아르바이트 등록 결제 — payment_gate / 서버 지갑 / 로컬 hold.
 */
import { getApiBaseUrl } from '../api/apiConfig';
import { getStoredAccessToken, notifyAuthSessionStale } from '../api/authToken';
import {
  capturePointHold,
  getActiveHoldsTotal,
  holdPoints,
  recruitApplySupplyVatTotal,
  refundPointHold,
} from '../payment/menuFeeConfig';
import { loadPointBalance, savePointBalance } from '../payment/paymentClientStore';

export const REGISTER_REFUND_WINDOW_MS = 10 * 60 * 1000;

/** 결제 확인 모달만 열고 등록 폼은 유지 */
export class RegisterPaymentPendingError extends Error {
  constructor() {
    super('REGISTER_PAYMENT_PENDING');
    this.name = 'RegisterPaymentPendingError';
  }
}

/** 잔액 부족·검증 실패 등 — 등록 폼 유지, 모달 닫지 않음 */
export class RegisterFlowAbortError extends Error {
  constructor(message = 'REGISTER_FLOW_ABORT') {
    super(message);
    this.name = 'RegisterFlowAbortError';
  }
}

export function isRegisterPaymentPendingError(e: unknown): boolean {
  return (
    e instanceof RegisterPaymentPendingError ||
    (e instanceof Error && e.message === 'REGISTER_PAYMENT_PENDING')
  );
}

export function isRegisterFlowAbortError(e: unknown): boolean {
  return (
    e instanceof RegisterFlowAbortError ||
    (e instanceof Error &&
      (e.message === 'REGISTER_FLOW_ABORT' ||
        e.message === 'INSUFFICIENT_POINTS' ||
        e.message === 'GUIN_ADDRESS_INVALID'))
  );
}

export function shouldKeepRegisterModalOpen(e: unknown): boolean {
  return isRegisterPaymentPendingError(e) || isRegisterFlowAbortError(e);
}

function handleWallet401(): void {
  notifyAuthSessionStale();
}

/** ilkkun-* 세션 — 서버 포인트를 로컬 표시와 동기화(활성 hold 차감 반영) */
export async function syncWalletBalanceFromServer(): Promise<number | null> {
  const token = getStoredAccessToken();
  if (!token?.startsWith('ilkkun-')) return null;
  try {
    const base = getApiBaseUrl().replace(/\/$/, '');
    const r = await fetch(`${base}/users/me/wallet-balance`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (r.status === 401) {
      handleWallet401();
      return null;
    }
    if (!r.ok) return null;
    const j = (await r.json().catch(() => ({}))) as { pointBalanceWon?: unknown };
    if (typeof j.pointBalanceWon !== 'number' || !Number.isFinite(j.pointBalanceWon)) {
      return null;
    }
    const serverBal = Math.max(0, Math.floor(j.pointBalanceWon));
    const activeHolds = getActiveHoldsTotal();
    const displayBal = Math.max(0, serverBal - activeHolds);
    savePointBalance(displayBal);
    return displayBal;
  } catch {
    return null;
  }
}

async function postMemberWalletSpendClient(
  amountWon: number,
  memo: string,
  idempotencyKey: string,
): Promise<{ pointBalanceWon: number; ledgerId: string }> {
  const token = getStoredAccessToken();
  if (!token?.startsWith('ilkkun-')) {
    throw new Error('앱 로그인이 필요합니다.');
  }
  const base = getApiBaseUrl().replace(/\/$/, '');
  const r = await fetch(`${base}/users/me/wallet-spend`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ amountWon, memo, idempotencyKey }),
  });
  const j = (await r.json().catch(() => ({}))) as {
    message?: string;
    pointBalanceWon?: number;
    ledgerId?: string;
  };
  if (r.status === 401) {
    handleWallet401();
    throw new Error('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
  }
  if (!r.ok) {
    throw new Error(String(j.message || '포인트 차감에 실패했습니다.'));
  }
  const bal =
    typeof j.pointBalanceWon === 'number' && Number.isFinite(j.pointBalanceWon)
      ? Math.max(0, Math.floor(j.pointBalanceWon))
      : loadPointBalance();
  savePointBalance(bal);
  return { pointBalanceWon: bal, ledgerId: String(j.ledgerId || idempotencyKey) };
}

async function postMemberWalletCreditClient(
  amountWon: number,
  memo: string,
  idempotencyKey: string,
): Promise<void> {
  const token = getStoredAccessToken();
  if (!token?.startsWith('ilkkun-')) return;
  const base = getApiBaseUrl().replace(/\/$/, '');
  const r = await fetch(`${base}/users/me/wallet-credit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ amountWon, memo, idempotencyKey }),
  });
  const j = (await r.json().catch(() => ({}))) as {
    message?: string;
    pointBalanceWon?: number;
  };
  if (r.status === 401) {
    handleWallet401();
    return;
  }
  if (!r.ok) {
    console.warn('[registerListingPayment] wallet-credit failed', j.message || r.status);
    return;
  }
  if (typeof j.pointBalanceWon === 'number' && Number.isFinite(j.pointBalanceWon)) {
    const activeHolds = getActiveHoldsTotal();
    savePointBalance(Math.max(0, Math.floor(j.pointBalanceWon) - activeHolds));
  }
}

/**
 * 결제 확인 [결제하고 등록] — ilkkun-* 는 서버 wallet-spend, 그 외 로컬 hold.
 */
export async function confirmRegisterListingFeePayment(
  jobData: Record<string, unknown>,
  feePageTitle: string,
  supplyWon: number,
): Promise<Record<string, unknown>> {
  const supply = Math.max(0, Math.floor(supplyWon || 0));
  const need = recruitApplySupplyVatTotal(supply).total;
  if (need <= 0) {
    return { ...jobData, _registerPaid: true };
  }

  const holdKey = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const catLabel = String(feePageTitle || '').trim() || '등록';
  const memo = `글 등록: ${catLabel} · 합계 ${need.toLocaleString('ko-KR')}원`;

  const token = getStoredAccessToken();
  if (token?.startsWith('ilkkun-')) {
    const { ledgerId, pointBalanceWon } = await postMemberWalletSpendClient(need, memo, holdKey);
    return {
      ...jobData,
      _registerPaid: true,
      registerHoldId: ledgerId,
      registerHoldAt: Date.now(),
      registerHoldAmountWon: need,
      registerHoldSource: 'server',
      registerHoldKey: holdKey,
    };
  }

  holdPoints({
    id: holdKey,
    menu: feePageTitle,
    reason: 'register',
    amount: need,
  });
  return {
    ...jobData,
    _registerPaid: true,
    registerHoldId: holdKey,
    registerHoldAt: Date.now(),
    registerHoldAmountWon: need,
    registerHoldSource: 'local',
    registerHoldKey: holdKey,
  };
}

/** @deprecated — confirmRegisterListingFeePayment 사용 */
export function stampRegisterAfterListingFeeHold(
  jobData: Record<string, unknown>,
  feePageTitle: string,
  supplyWon: number,
): Record<string, unknown> {
  const need = recruitApplySupplyVatTotal(Math.max(0, Math.floor(supplyWon || 0))).total;
  const holdId = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (need > 0) {
    holdPoints({
      id: holdId,
      menu: feePageTitle,
      reason: 'register',
      amount: need,
    });
  }
  return {
    ...jobData,
    ...(need > 0
      ? {
          registerHoldId: holdId,
          registerHoldAt: Date.now(),
          registerHoldAmountWon: need,
          registerHoldSource: 'local',
        }
      : {}),
    _registerPaid: true,
  };
}

/** 등록 API 실패 등 — 결제 직후 hold/서버 차감 환불 */
export async function refundRegisterListingFeeHold(
  row: Record<string, unknown> | null | undefined,
): Promise<void> {
  if (!row) return;
  const holdId = String(row.registerHoldId || '').trim();
  const amount = Math.max(0, Math.floor(Number(row.registerHoldAmountWon) || 0));
  const source = String(row.registerHoldSource || 'local');
  if (!holdId && amount <= 0) return;

  if (source === 'server' && amount > 0) {
    await postMemberWalletCreditClient(
      amount,
      `글 등록 취소 환불 · ${holdId.slice(0, 8)}`,
      `refund_${holdId}`,
    );
    return;
  }
  if (holdId) refundPointHold(holdId);
}

/** 등록글 삭제 시 hold 정산 — 10분 이내 환불, 이후 확정(capture) */
export async function settleRegisterListingFeeHold(
  row: Record<string, unknown> | null | undefined,
  refundWindowMs: number = REGISTER_REFUND_WINDOW_MS,
): Promise<void> {
  if (!row) return;
  const holdId = String(row.registerHoldId || '').trim();
  const holdAt = Number(row.registerHoldAt || 0);
  const amount = Math.max(0, Math.floor(Number(row.registerHoldAmountWon) || 0));
  const source = String(row.registerHoldSource || 'local');
  if (!holdId && amount <= 0) return;

  const within = holdAt > 0 && Date.now() - holdAt <= refundWindowMs;
  try {
    if (within) {
      await refundRegisterListingFeeHold(row);
      return;
    }
    if (source === 'local' && holdId) {
      capturePointHold(holdId);
    }
    /* server 차감은 10분 초과 시 환불 없음(확정) */
  } catch (e) {
    console.warn('[settleRegisterListingFeeHold] failed', e);
  }
}

export function formatRegisterCreateFailureMessage(
  e: unknown,
  apiBase: string,
  useMock: boolean,
): string {
  const m = e instanceof Error ? e.message : String(e);
  const status = (e as { status?: number })?.status;
  if (status === 401 || /로그인|세션|AUTH_TOKEN/i.test(m)) {
    return '로그인 세션이 만료되었습니다.\n로그아웃 후 다시 로그인해 주세요.';
  }
  return `공고 등록에 실패했습니다.\n${m}\n\n연결: ${useMock ? '모크(로컬 저장)' : '실서버 API'} · ${apiBase}`;
}
