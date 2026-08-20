/**
 * 맛대맛 — 상점주 독립(직접) 정산 구조.
 *
 * 핵심 설계: 결제 금액이 "맛대맛 플랫폼 서버/원장"을 거치지 않고,
 * 각 상점이 보유한 PG 가맹점(서브몰) 자격으로 PG사를 "프런트에서 직접" 호출 →
 * 상점주 정산 계좌로 즉시 입금(Direct Settlement)된다.
 *
 * 보안 원칙:
 *  - 프런트에는 PG "클라이언트(공개) 키"만 둔다. 실제 시크릿 키는 절대 클라이언트에 두지 않는다.
 *    (Toss/NicePay 등은 결제창 호출용 publishable client key 를 프런트에서 사용하도록 허용)
 *  - 정산 계좌는 표시용 마스킹 값만 보유한다.
 */

export type PgProvider = 'tosspayments' | 'nicepay' | 'kakaopay' | 'kcp';

/** 상점 정산 계좌(표시용 — 마스킹) */
export interface SettlementAccount {
  bank: string;
  /** 예: "1234-**-**89" */
  accountMasked: string;
  holder: string;
}

/** 상점 카드가 보유하는 독립 정산 설정 */
export interface DirectSettlementConfig {
  /** 상점 고유 가맹점 ID (PG 서브몰 ID) */
  merchantId: string;
  pgProvider: PgProvider;
  /** PG 결제창 호출용 공개 클라이언트 키 (시크릿 아님) */
  pgClientKey: string;
  /** 상점 입금 계좌(마스킹) */
  settlementAccount: SettlementAccount;
  /**
   * 플랫폼 원장 미경유(상점 계좌 직입금).
   * 항상 true — 맛대맛은 중개 수수료를 별도 청구하되 결제 자금은 보유하지 않는다.
   */
  bypassPlatformLedger: true;
}

/** PG사로 보낼 결제창 호출 페이로드(직접 호출) */
export interface DirectPaymentRequest {
  provider: PgProvider;
  clientKey: string;
  merchantId: string;
  orderId: string;
  orderName: string;
  amount: number;
  /** 자금 귀속처: 상점 계좌(플랫폼 아님) */
  settleTo: SettlementAccount;
  /** 플랫폼 서버 경유 여부 — 직접 정산이므로 false */
  routeThroughPlatform: false;
  createdAt: string;
}

/** 주문 1건 → 상점 PG 직접 호출 페이로드 생성 (플랫폼 서버 미경유) */
export function buildDirectPaymentRequest(
  settlement: DirectSettlementConfig,
  order: { orderName: string; amount: number },
): DirectPaymentRequest {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return {
    provider: settlement.pgProvider,
    clientKey: settlement.pgClientKey,
    merchantId: settlement.merchantId,
    orderId: `MDM-${settlement.merchantId}-${stamp}${rand}`,
    orderName: order.orderName,
    amount: order.amount,
    settleTo: settlement.settlementAccount,
    routeThroughPlatform: false,
    createdAt: new Date().toISOString(),
  };
}

/**
 * 실제 결제창 호출 자리(목업).
 * 운영에서는 provider 별 SDK 로 교체:
 *   tosspayments: loadTossPayments(clientKey).requestPayment(...)
 *   nicepay:      AUTHNICE.requestPay(...)
 * 자금은 merchantId(서브몰) 계좌로 직접 정산되고, 플랫폼 서버는 호출 경로에 없다.
 */
export async function requestDirectSettlement(
  settlement: DirectSettlementConfig,
  order: { orderName: string; amount: number },
): Promise<DirectPaymentRequest> {
  const req = buildDirectPaymentRequest(settlement, order);
  // eslint-disable-next-line no-console
  console.info('[matdaemat] direct settlement (platform bypass)', req);
  return req;
}
