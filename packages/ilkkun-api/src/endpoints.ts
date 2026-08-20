/**
 * Node(ilkkun mobile server) 공개·관리자 API 경로 조각.
 * 규칙: 항상 **`/` 로 시작**하는 path segment (`베이스가 …/api` 일 때 `…/api` + 이 값 = 최종 URL).
 * (`fetchPublicApiJson` 등에서도 선행 슬래시 없으면 보정하지만, 여기선 통일해 둠.)
 */
export const API_PATHS = {
  MOBILE_PAGE_NOTICES: '/mobile-page-notices',
  /** 공개: 카테고리별 maxDays·feeWon (관리자 저장본과 동일 스키마) */
  MOBILE_LISTING_CATEGORY_RULES: '/mobile/listing-category-rules',
  /** 인증: 로그인 회원 월정액(한 달 무제한 등록) 유효 여부 */
  MOBILE_ME_MONTHLY_FLAT_PASS: '/mobile/me/monthly-flat-pass',
  /** 인증(권장): 카테고리별 부과액 + 월정액 반영 요약 — 결제창 표시용 */
  MOBILE_ME_LISTING_PAYMENT_PREVIEW: '/mobile/me/listing-payment-preview',
  /** 공개: 카테고리별 건당매칭비용(공급가) — 관리자 「모바일매칭비용」 저장본 */
  MOBILE_MATCH_FEE_RULES: '/mobile/match-fee-rules',
  /** 인증: 등록비·매칭비 결제창 견적(공급가·부가세·합계·잔액) */
  MOBILE_ME_FEE_QUOTE: '/mobile/me/fee-quote',
  /** 인증: 포인트로 등록비·매칭비 결제(멱등) */
  MOBILE_ME_FEE_CHARGE: '/mobile/me/fee-charge',
  /** 관리자: 수수료 결제·환급 정산 목록·집계 */
  ADMIN_FEE_CHARGES: '/admin/fee-charges',
  /**
   * 공개: 심부름 AI 자동배차 설정(on/off·반경·제안 응답 시간).
   * Nginx 에 `location ^~ /api/errand` 가 이미 있어 별도 프록시 설정 없이 Node 로 갑니다.
   * (다른 prefix 를 쓰면 Spring 으로 넘어가 502)
   */
  MOBILE_ERRAND_AI_DISPATCH_CONFIG: '/errand/ai-dispatch-config',
} as const;

export type ApiPathKey = keyof typeof API_PATHS;
