/**
 * @ilkkun/api — 모바일·PC 관리자 공용 API 계층
 */
export { API_PATHS, type ApiPathKey } from './endpoints';
export { ILKKUN_DEFAULT_PUBLIC_API_ORIGIN } from './constants';
export { normalizeApiBaseUrl } from './http/normalizeApiBase';
export { collectPublicApiBases } from './http/collectPublicApiBases';
export { ERRAND_CATEGORY_CANONICAL } from './contract/errandCanonical';
export {
  PAGE_NOTICE_SERVER_KEYS,
  type PageNoticeServerKey,
} from './contract/pageNotices';
export {
  OPERATOR_CHAT_PAGE_TITLE,
  OPERATOR_CHAT_PAGE_TITLE_LEGACY,
  isOperatorChatHomeMenuLabel,
} from './contract/operatorChatCanonical';
export {
  RECRUIT_MENU_KEYS,
  RECRUIT_PAGE_TITLE,
  MATCH_HISTORY_PAGE_TITLE,
  MATCH_HISTORY_LEGACY_PAGE_TITLE,
  RECRUIT_DB_STATUS,
  RECRUIT_MATCH_SOURCE_PAGE,
  RECRUIT_APPLY_BUTTON_LABEL,
  RECRUIT_MATCH_PROGRESS_STATUS,
  RECRUIT_PENDING_APPLICATION_STATUSES,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
  isMatchHistoryPageTitle,
  normalizeRecruitPageTitleToMenuKey,
  resolveRecruitMatchMenuKey,
  recruitOriginIdleStatusForJobType,
  recruitMatchProgressStatus,
  isRecruitMatchPendingStatus,
  getRecruitApplyButtonLabels,
  adminRecruitLiveDisplayStatus,
  liveMatchRowCenterStatus,
  isRecruitLiveMatchChannelRow,
  isRecruitEmployerAuthorListing,
  isRecruitAdminLiveMatchingOriginVisible,
  isRecruitAdminLiveMatchingListVisible,
  isRecruitOriginDoneForLiveList,
  resolveRecruitMatchWindowEndMs,
  isRecruitLiveMatchWindowActive,
  isRecruitMatchWindowExpired,
  RECRUIT_MATCH_WINDOW_MS,
  type RecruitMenuKey,
} from './contract/recruitUiCanonical';
export {
  LISTING_CATEGORY_KEYS,
  LISTING_CATEGORY_RULES_LOCAL_STORAGE_KEY,
  MONTHLY_FLAT_PASS_RECORDS_LOCAL_STORAGE_KEY,
  LISTING_REGISTRATION_VAT_RATE,
  listingVatWonFromSupply,
  listingTotalWithVatFromSupply,
  type ListingCategoryKey,
  type CategoryListingRule,
  type MobileListingCategoryRulesPayload,
  type MonthlyFlatMemberKind,
  type MonthlyFlatPassRecord,
  type MobileMonthlyFlatPassStatusPayload,
  type MobileListingPaymentPreviewPayload,
  LISTING_FEE_REQUIRED_CATEGORY_KEYS,
} from './contract/listingAndMonthlyPass';
export {
  MATCH_FEE_CATEGORY_KEYS,
  MATCH_FEE_RULES_LOCAL_STORAGE_KEY,
  FEE_CHARGE_KINDS,
  FEE_CHARGE_STATUSES,
  matchFeeVatWonFromSupply,
  matchFeeTotalWithVatFromSupply,
  type MatchFeeCategoryKey,
  type CategoryMatchFeeRule,
  type MobileMatchFeeRulesPayload,
  type FeeChargeKind,
  type FeeChargeStatus,
  type MobileFeeChargeRecord,
  type MobileFeeQuotePayload,
  type MobileFeeChargeRequest,
  type MobileFeeChargeResponse,
  type AdminFeeChargeSummaryRow,
  type AdminFeeChargesPayload,
} from './contract/matchFeeAndCharges';
export {
  ERRAND_AI_DISPATCH_CONFIG_DEFAULT,
  ERRAND_AI_DISPATCH_CONFIG_LOCAL_STORAGE_KEY,
  ERRAND_AI_DISPATCH_RADIUS_KM_MIN,
  ERRAND_AI_DISPATCH_RADIUS_KM_MAX,
  ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN,
  ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX,
  clampErrandAiDispatchRadiusKm,
  clampErrandAiDispatchProposalTimeoutSec,
  normalizeErrandAiDispatchConfig,
  type ErrandAiDispatchConfig,
  type ErrandAiDispatchConfigPayload,
} from './contract/errandAiDispatch';
export * as pageNoticesFeature from './features/pageNotices';
export { computeListSigV1 } from './jobs/listSigV1';
export {
  normalizeJobsListWantType,
  resolveJobsListCacheScopeFromWantType,
  jobsListSigRedisKey,
  jobsListBodyRedisKey,
  type JobsListWantType,
} from './jobs/jobsListCacheKeys';

// ============================================
// 공용 모듈 (모바일·PC 관리자 공유)
// ============================================

// 이벤트 버스
export {
  EventBus,
  eventBus,
  EVENT_TOPICS,
  emitEvent,
  subscribeToEvent,
  type EventPayloads,
} from './shared/eventBus';

// 공용 React 훅은 mobile/admin 각 프로젝트에서 로컬로 유지합니다.

// 포맷팅 함수
export {
  formatPhoneNumber,
  formatCurrency,
  formatDateKorean,
  formatTime,
  formatRelativeTime,
  formatFileSize,
  formatPercent,
  extractNumbers,
  maskEmail,
  maskName,
  truncate,
  camelCaseToKorean,
} from './shared/formatters';

// 캐시 저장소
export {
  cache,
  cacheAsync,
  type CacheStore,
} from './shared/storage';
