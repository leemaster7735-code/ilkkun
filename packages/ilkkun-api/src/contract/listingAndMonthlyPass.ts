import { ERRAND_CATEGORY_CANONICAL } from './errandCanonical';

/**
 * 모바일 메뉴(카테고리)별 등록 노출 기간·건당 등록비 + 월정액(무제한 등록) 패스
 *
 * PC `admin/services/listingDuration/listingDurationStore.ts` ·
 * `admin/services/monthlyFlatPass/monthlyFlatPassStore.ts` 와
 * 문자열 키·JSON 필드명을 동일하게 유지합니다. (Node/Java 구현 시 이 타입을 기준으로 직렬화)
 * 심부름 항목은 `contract/errandCanonical` 의 `ERRAND_CATEGORY_CANONICAL` 과 동일 문자열입니다.
 * `LISTING_CATEGORY_KEYS` 순서·멤버는 루트 `npm run verify:contracts`(또는 `verify:listing-category-contract`) 로 검증합니다.
 */

/** GET 응답 `rules` 객체의 키 — 순서는 UI 표시용으로만 쓰이며 JSON 객체에서는 무관 */
export const LISTING_CATEGORY_KEYS = [
  '구인',
  '구직',
  '일당',
  '아르바이트',
  '부동산',
  '상품판매',
  ERRAND_CATEGORY_CANONICAL,
] as const;

export type ListingCategoryKey = (typeof LISTING_CATEGORY_KEYS)[number];

/** 건당·월정액 공통 — 공급가(원)에 대한 부가세 10% (원 미만 절사) */
export const LISTING_REGISTRATION_VAT_RATE = 0.1 as const;

export function listingVatWonFromSupply(supplyWon: number): number {
  const s = Math.max(0, Math.floor(Number(supplyWon) || 0));
  return Math.floor(s * LISTING_REGISTRATION_VAT_RATE);
}

export function listingTotalWithVatFromSupply(supplyWon: number): number {
  const s = Math.max(0, Math.floor(Number(supplyWon) || 0));
  return s + listingVatWonFromSupply(s);
}

export type CategoryListingRule = {
  /** 시작일 포함 최대 노출 일수 */
  maxDays: number;
  /**
   * 건당 등록비 **공급가(부가세 제외, 원)**.
   * 모바일 결제·포인트 차감은 `listingTotalWithVatFromSupply(feeWon)` 기준(부가세 10% 별도).
   */
  feeWon: number;
};

/** `GET /mobile/listing-category-rules` 등 공개 조회 응답 */
export type MobileListingCategoryRulesPayload = {
  rules: Record<ListingCategoryKey, CategoryListingRule>;
  /** 선택: 서버 수정 시각(ms). 앱 캐시 무효화용 */
  updatedAtMs?: number;
};

/** PC·모바일 웹 브라우저 localStorage (동일 origin 공유 시) */
export const LISTING_CATEGORY_RULES_LOCAL_STORAGE_KEY = 'ilkkun_listing_category_rules_v1' as const;

export type MonthlyFlatMemberKind = '개인회원' | '기업회원';

/** 관리자가 등록한 월정액(월회원) 1건 — DB/API 행에 매핑 */
export type MonthlyFlatPassRecord = {
  id: string;
  memberKind: MonthlyFlatMemberKind;
  /** 회원 식별(로그인 ID 등). 모바일 `me` 와 매칭 시 사용 */
  loginId: string;
  personName: string;
  tradeName: string;
  phone: string;
  /** 월정액 공급가(부가세 제외, 원) */
  monthlyFeeExVatWon: number;
  /** 부가세 10% (원) */
  monthlyVatWon: number;
  /** 합계 = 공급가 + 부가세 — 선납 총액·집계에 사용 */
  monthlyFeeTotalWon: number;
  periodStartYmd: string;
  periodEndYmd: string;
  registeredAtMs: number;
};

export const MONTHLY_FLAT_PASS_RECORDS_LOCAL_STORAGE_KEY = 'ilkkun_pc_monthly_flat_pass_records_v1' as const;

/** 로그인 회원 기준 오늘(서버 일자) 월정액 유효 여부 */
export type MobileMonthlyFlatPassStatusPayload = {
  active: boolean;
  periodStartYmd?: string;
  periodEndYmd?: string;
  memberKind?: MonthlyFlatMemberKind;
  recordId?: string;
};

/**
 * 등록 직전 포인트 안내(권장).
 * - 공급가·부가세·합계: 일반 회원은 건당 규칙 + 부가세 10%.
 * - 월정액 유효 시: 글 등록 결제창에서는 **부가세·합계 모두 0원**(월정액 선납에 부가세 포함 가정).
 * 서버는 등록 확정 API에서 동일 규칙으로 재검증해야 함.
 */
export type MobileListingPaymentPreviewPayload = {
  categoryKey: ListingCategoryKey;
  maxDays: number;
  /** @deprecated 호환 — `feeExVatWon` 과 동일 의미로 취급 */
  baseFeeWon?: number;
  /** 건당 등록비 공급가(부가세 제외) */
  feeExVatWon: number;
  /** 부가세 10% (월정액 활성 시 0) */
  vatWon: number;
  /** 공급가+부가세 (월정액 활성 시 0) */
  feeTotalWon: number;
  monthlyPassActive: boolean;
  /** 결제창 합계 표시(월정액 시 0) — 보통 feeTotalWon 과 동일 */
  displayFeeWon: number;
  /** 실제 포인트 차감 합계(월정액 시 0) — 보통 feeTotalWon 과 동일 */
  chargeFeeWon: number;
  /** 결제창 부가세 표시(월정액 시 0) */
  displayVatWon: number;
  chargeVatWon: number;
};

/**
 * 등록비 결제가 **필수**인 모바일 메뉴 — 7개 전체(`LISTING_CATEGORY_KEYS` 와 동일).
 * 서버는 이 키의 `feeWon` 이 0보다 크면 결제 없이는 글 등록을 거절한다.
 */
export const LISTING_FEE_REQUIRED_CATEGORY_KEYS = LISTING_CATEGORY_KEYS;
