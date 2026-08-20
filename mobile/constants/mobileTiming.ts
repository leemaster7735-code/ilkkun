import { getBatterySaverMultiplier } from '../services/utils/batterySaverStore';

/**
 * 모바일 앱·웹 타이밍 — 동일 값 사용(테스트·화면 일치).
 * APK 전용 지연은 제거했습니다.
 */

/** 목록·채팅 동기화 주기(ms) — SSE 연결 시 폴링은 SubPageView 에서 생략 */
export const MOBILE_GLOBAL_REFRESH_MS = 15_000;

/** @deprecated `getMobileListPollMs()` — 하위 호환 */
export const MOBILE_GLOBAL_REFRESH_MS_WEB = MOBILE_GLOBAL_REFRESH_MS;
export const MOBILE_GLOBAL_REFRESH_MS_NATIVE = MOBILE_GLOBAL_REFRESH_MS;

/** 구인·구직·일당·아르바이트 라이브 목록 */
export const MOBILE_RECRUIT_LIVE_POLL_MS = 12_000;
export const MOBILE_RECRUIT_LIVE_POLL_MS_WEB = MOBILE_RECRUIT_LIVE_POLL_MS;
export const MOBILE_RECRUIT_LIVE_POLL_MS_NATIVE = MOBILE_RECRUIT_LIVE_POLL_MS;

/** 채팅·운영관리자 상담(V2) 폴링 — SSE 미연결 시만 (1초는 발열 과다) */
export const MOBILE_CHAT_POLL_MS = 5_000;
/** SSE 연결 시 채팅 폴백 폴링 (발열 완화) */
export const MOBILE_CHAT_POLL_SSE_FALLBACK_MS = 120_000;
/** SSE 끊김·백그라운드 채팅 폴백 — 10+시간 심부름·동시접속 시 발열 완화 */
export const MOBILE_CHAT_POLL_DISCONNECTED_MS = 180_000;

/** 백그라운드 trade room bulk pull 최대 건수(이전 40 → 발열·DB 부하) */
export const MOBILE_CHAT_BACKGROUND_BULK_PULL_MAX = 5;

/**
 * SSE — 레거시 지연 해제(ms). Phase 0 부터 RealtimeClient 가 백그라운드 즉시 idle.
 * @deprecated appForegroundState + RealtimeClient.backgroundIdle 사용
 */
export const MOBILE_SSE_HIDDEN_RELEASE_MS = 0;

/** 매칭내역 심부름 마감 스윕 */
export const MOBILE_MATCH_HISTORY_SWEEP_MS = 5_000;

/** 매칭내역 목록 폴링 */
export const MOBILE_MATCH_HISTORY_LIST_POLL_MS = 12_000;

/** 매칭신청확인 상세 모달 */
export const MOBILE_MATCH_HISTORY_DETAIL_POLL_MS = 8_000;

/** 페이지 하단 공지·배너 슬롯 */
export const MOBILE_PAGE_NOTICE_POLL_MS = 10_000;

/** 홈·목록 배너 캐러셀 — 3초는 APK GPU 발열이 커서 8초 */
export const MOBILE_AD_CAROUSEL_MS = 8_000;

/**
 * @deprecated Phase 0 — AI offer HTTP interval 폴링 제거(SSE·FCM·포그라운드 1회 pull).
 */
export const MOBILE_ERRAND_AI_POLL_MS = 15_000;

/**
 * 심부름 AI GPS — 배민·쿠팡식: FGS + 드문 POST·큰 distanceFilter.
 * 서버 MAX_AGE 5분 — 3~4분 주기 캐시 심박으로 충분.
 */
export const MOBILE_ERRAND_AI_GPS_MIN_MS = 180_000;

/** 절전 배수 적용 후에도 GPS 주기는 이 값을 넘지 않음(서버 MAX_AGE 5분 여유) */
export const MOBILE_ERRAND_AI_GPS_MAX_MS = 240_000;

/**
 * AI offer 안전망 — 제안 timeout(~30s)보다 짧게. Native FGS 없을 때(웹)만.
 */
export const MOBILE_ERRAND_AI_OFFER_SOFT_POLL_MS = 12_000;

/** 심부름 목록 GET /api/errand 폴링 — AI Host 폴백과 공유 */
export const MOBILE_ERRAND_LIST_POLL_MS = 30_000;

/** 구인·구직 등록·수정 POST — DB 커밋 대기(기본 fetch 10초보다 길게) */
export const HTTP_JOB_WRITE_TIMEOUT_MS = 45_000;

/** REST 목록 fetch 타임아웃 — 앱·웹 동일 */
export const MOBILE_LIST_FETCH_TIMEOUT_MS = 25_000;

/** 심부름 서버 배차 엔진 — GET /api/errand/dispatch/:id 폴링 (관제·단건, ≥5s) */
export const ERRAND_DISPATCH_POLL_MS = 5_000;

export function getMobileListPollMs(): number {
  return MOBILE_GLOBAL_REFRESH_MS;
}

export function getMobileRecruitLiveListPollMs(): number {
  return MOBILE_RECRUIT_LIVE_POLL_MS * getBatterySaverMultiplier();
}

export function getMobileChatPollMs(): number {
  return MOBILE_CHAT_POLL_MS;
}

export function getMobileChatPollSseFallbackMs(): number {
  return MOBILE_CHAT_POLL_SSE_FALLBACK_MS;
}

export function getMobileChatPollDisconnectedMs(): number {
  return MOBILE_CHAT_POLL_DISCONNECTED_MS;
}

export function getMobileSseHiddenReleaseMs(): number {
  return MOBILE_SSE_HIDDEN_RELEASE_MS;
}

export function getMobileChatBackgroundBulkPullMax(): number {
  return MOBILE_CHAT_BACKGROUND_BULK_PULL_MAX;
}

export function getMobileMatchHistorySweepMs(): number {
  return MOBILE_MATCH_HISTORY_SWEEP_MS;
}

export function getMobileMatchHistoryListPollMs(): number {
  return MOBILE_MATCH_HISTORY_LIST_POLL_MS;
}

export function getMobileMatchHistoryDetailPollMs(): number {
  return MOBILE_MATCH_HISTORY_DETAIL_POLL_MS;
}

export function getMobilePageNoticePollMs(): number {
  return MOBILE_PAGE_NOTICE_POLL_MS;
}

export function getMobileAdCarouselMs(): number {
  return MOBILE_AD_CAROUSEL_MS;
}

export function getMobileErrandAiPollMs(): number {
  return MOBILE_ERRAND_AI_POLL_MS * getBatterySaverMultiplier();
}

export function getMobileErrandAiGpsMinMs(): number {
  return Math.min(
    MOBILE_ERRAND_AI_GPS_MAX_MS,
    MOBILE_ERRAND_AI_GPS_MIN_MS * getBatterySaverMultiplier(),
  );
}

export function getMobileErrandAiOfferSoftPollMs(): number {
  return MOBILE_ERRAND_AI_OFFER_SOFT_POLL_MS * getBatterySaverMultiplier();
}

export function getMobileErrandDispatchPollMs(): number {
  return ERRAND_DISPATCH_POLL_MS * getBatterySaverMultiplier();
}

export function getMobileErrandListPollMs(): number {
  return MOBILE_ERRAND_LIST_POLL_MS * getBatterySaverMultiplier();
}
