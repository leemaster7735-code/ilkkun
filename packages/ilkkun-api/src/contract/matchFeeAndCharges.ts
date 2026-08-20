import { ERRAND_CATEGORY_CANONICAL } from './errandCanonical';
import { listingTotalWithVatFromSupply, listingVatWonFromSupply } from './listingAndMonthlyPass';

/**
 * 모바일 **매칭 신청 수수료(건당매칭비용)** 와 수수료 결제·환급 원장 계약.
 *
 * - 등록비(건당등록비)는 `contract/listingAndMonthlyPass.ts` 의 `CategoryListingRule.feeWon`.
 * - 매칭비는 **매칭이 있는 5개 메뉴만**: 구인·구직·일당·아르바이트·심부름.
 *   (부동산·상품판매는 매칭 신청이 없어 매칭비 대상이 아님)
 * - 부가세는 등록비와 동일한 10%(원 미만 절사) 규칙을 재사용한다.
 * - `MATCH_FEE_CATEGORY_KEYS` 순서·멤버는 루트 `npm run verify:contracts`
 *   (`verify:match-fee-contract`) 로 서버 구현과 정렬을 검증한다.
 */

/** GET 응답 `rules` 객체의 키 — 순서는 관리자 표 표시용 */
export const MATCH_FEE_CATEGORY_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  ERRAND_CATEGORY_CANONICAL,
] as const;

export type MatchFeeCategoryKey = (typeof MATCH_FEE_CATEGORY_KEYS)[number];

/** 매칭비 부가세·합계 — 등록비와 동일 규칙(10%, 절사) */
export function matchFeeVatWonFromSupply(supplyWon: number): number {
  return listingVatWonFromSupply(supplyWon);
}

export function matchFeeTotalWithVatFromSupply(supplyWon: number): number {
  return listingTotalWithVatFromSupply(supplyWon);
}

export type CategoryMatchFeeRule = {
  /**
   * 건당 매칭비용 **공급가(부가세 제외, 원)**.
   * 실제 포인트 차감은 `matchFeeTotalWithVatFromSupply(feeWon)`.
   */
  feeWon: number;
};

/** `GET /mobile/match-fee-rules` 공개 조회 응답 (관리자 저장본과 동일 스키마) */
export type MobileMatchFeeRulesPayload = {
  rules: Record<MatchFeeCategoryKey, CategoryMatchFeeRule>;
  /** 서버 수정 시각(ms) — 앱 캐시 무효화용 */
  updatedAtMs?: number;
};

/** PC·모바일 브라우저 localStorage 캐시 키 */
export const MATCH_FEE_RULES_LOCAL_STORAGE_KEY = 'ilkkun_match_fee_rules_v1' as const;

/** 수수료 종류 — 등록비 / 매칭비 */
export const FEE_CHARGE_KINDS = ['listing', 'match'] as const;
export type FeeChargeKind = (typeof FEE_CHARGE_KINDS)[number];

/**
 * 결제 행 상태.
 * - `paid`: 포인트 차감 완료, 아직 등록/매칭 신청이 확정되지 않음
 * - `consumed`: 해당 글/매칭내역 생성까지 완료
 * - `refunded`: 환급 완료(매칭 신청자 취소 등) — 등록비는 환급 대상이 아님
 */
export const FEE_CHARGE_STATUSES = ['paid', 'consumed', 'refunded'] as const;
export type FeeChargeStatus = (typeof FEE_CHARGE_STATUSES)[number];

/** 수수료 결제 1건 (정산 원장 행) */
export type MobileFeeChargeRecord = {
  id: string;
  kind: FeeChargeKind;
  /** 카테고리 키(구인·구직·일당·아르바이트·부동산·상품판매·심부름) */
  menuKey: string;
  /** 결제한 회원 loginId */
  loginId: string;
  /** 등록비: 글 id / 매칭비: 매칭내역(MH) id */
  targetId: string;
  /** 매칭비: 원글 id */
  originId?: string;
  supplyWon: number;
  vatWon: number;
  totalWon: number;
  status: FeeChargeStatus;
  paidAtMs: number;
  consumedAtMs?: number;
  refundedAtMs?: number;
  refundReason?: string;
  memo?: string;
};

/** 결제창 표시용 견적 — 서버가 관리자 설정으로 계산(클라이언트 값 신뢰 안 함) */
export type MobileFeeQuotePayload = {
  kind: FeeChargeKind;
  menuKey: string;
  supplyWon: number;
  vatWon: number;
  totalWon: number;
  /** 회원 포인트 잔액(원) */
  balanceWon: number;
  /** 잔액 부족 여부 — true 면 결제 버튼 비활성 */
  insufficient: boolean;
  /** 등록비: 월정액 유효 시 0원 처리 */
  monthlyPassActive?: boolean;
  /** 이미 결제된 건이면 그 결제 id (중복 결제 방지) */
  paidChargeId?: string;
};

/** `POST /mobile/me/fee-charge` 요청 */
export type MobileFeeChargeRequest = {
  kind: FeeChargeKind;
  menuKey: string;
  /** 등록비: 클라이언트가 만든 글 id / 매칭비: 매칭내역 id */
  targetId: string;
  /** 매칭비 필수 — 원글 id */
  originId?: string;
};

/** `POST /mobile/me/fee-charge` 응답 */
export type MobileFeeChargeResponse = {
  ok: true;
  charge: MobileFeeChargeRecord;
  /** 결제 후 잔액 */
  balanceWon: number;
  /** 서버가 이미 결제된 건을 재사용한 경우 true */
  reused?: boolean;
};

/** 관리자 정산 — 메뉴·종류별 집계 1행 */
export type AdminFeeChargeSummaryRow = {
  kind: FeeChargeKind;
  menuKey: string;
  paidCount: number;
  supplyWon: number;
  vatWon: number;
  totalWon: number;
  refundedCount: number;
  refundedWon: number;
  /** 총 결제 − 환급 */
  netWon: number;
};

/** `GET /admin/fee-charges` 응답 */
export type AdminFeeChargesPayload = {
  rows: MobileFeeChargeRecord[];
  summary: AdminFeeChargeSummaryRow[];
  fromYmd?: string;
  toYmd?: string;
};
