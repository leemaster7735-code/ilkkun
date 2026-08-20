/**
 * 등록비·매칭비 **결제창** 요청 스토어 (플랫폼 인프라).
 *
 * 각 메뉴 화면이 JSX 를 고치지 않고 `requestFeePaymentPrompt()` 한 줄로 결제창을 띄운다.
 * 실제 렌더는 앱 루트의 `FeePaymentPromptHost` 가 담당하고, 결제 성공/취소를 Promise 로 돌려준다.
 * 결제 자체는 `feeChargeApi.payFeeCharge` — 서버가 금액을 계산·차감하고 결제 id 를 준다.
 */
import type { FeeChargeKind } from '@ilkkun/api';

export type FeePaymentPromptRequest = {
  kind: FeeChargeKind;
  /** 카테고리 키(구인·구직·일당·아르바이트·부동산·상품판매·심부름) */
  menuKey: string;
  /** 결제 멱등 대상 키 — 같은 시도의 재시도는 같은 값 */
  targetId: string;
  /** 매칭비 필수 — 원글 id */
  originId?: string;
  title: string;
  subtitle?: string;
  /** 표시용 공급가(원). 합계·부가세는 결제창이 10% 로 계산 */
  supplyWon: number;
  confirmLabel?: string;
};

export type FeePaymentPromptResult = {
  paid: boolean;
  /** 결제 성공 시 서버 결제 id — 등록·신청 본문에 실어 보낸다 */
  chargeId?: string;
};

export type FeePaymentPromptState = {
  open: boolean;
  request: FeePaymentPromptRequest | null;
};

let state: FeePaymentPromptState = { open: false, request: null };
let resolveCurrent: ((r: FeePaymentPromptResult) => void) | null = null;
const listeners = new Set<(s: FeePaymentPromptState) => void>();

function emit(): void {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      /* ignore */
    }
  });
}

export function subscribeFeePaymentPrompt(fn: (s: FeePaymentPromptState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getFeePaymentPromptState(): FeePaymentPromptState {
  return state;
}

/**
 * 결제창을 띄우고 결과를 기다린다. 이미 열려 있으면 이전 요청은 취소로 정리한다.
 */
export function requestFeePaymentPrompt(
  request: FeePaymentPromptRequest,
): Promise<FeePaymentPromptResult> {
  if (resolveCurrent) {
    const stale = resolveCurrent;
    resolveCurrent = null;
    stale({ paid: false });
  }
  state = { open: true, request };
  emit();
  return new Promise<FeePaymentPromptResult>((resolve) => {
    resolveCurrent = resolve;
  });
}

/** 호스트 전용 — 결제 성공/취소 확정 */
export function settleFeePaymentPrompt(result: FeePaymentPromptResult): void {
  const fn = resolveCurrent;
  resolveCurrent = null;
  state = { open: false, request: null };
  emit();
  try {
    fn?.(result);
  } catch {
    /* ignore */
  }
}
