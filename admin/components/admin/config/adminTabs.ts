/**
 * PC 관리자 탭 키 목록
 * ✅ 탭/페이지를 추가할 때 여기만 업데이트하면, 안전체크와 타입이 같이 따라오도록 분리
 * (디자인/동작에는 영향 없음)
 */

export const ADMIN_TAB_KEYS = [
  'dashboard',
  'live_matching',
  'live_completed',
  'real_estate_info',
  'real_estate_completed',
  'product_auction',
  'product_auction_completed',
  'errand_info',
  'errand_completed',
  'errand_unfilled',
  'community_info',
  'chat_info',
  'chat_info_operator',
  'chat_info_member',
  'realtime_monitoring',
  'perf_dashboard',
  'new_members',
  'all_members',
  'withdrawn_members',
  'env_settings',
  'env_page_ads',
  'page_notices',
  'branch_mgmt',
  'worker_point_inout',
  'worker_point_history',
  'registration_fee_mgmt',
  'worker_rating_mgmt',
  /** @deprecated 예전 사이드바 저장값 호환 */
  'worker_review_mgmt',
  /** @deprecated 예전 사이드바 저장값 호환 */
  'worker_settlement',
  'admin_settings',
] as const;

export type AdminTabKey = (typeof ADMIN_TAB_KEYS)[number];

export const SUPPORTED_ADMIN_TABS = new Set<string>(ADMIN_TAB_KEYS as readonly string[]);
