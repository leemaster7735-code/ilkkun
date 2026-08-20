/** 심부름 AI 자동배차 — 서버 상수 (단일 소스) */

export const ERRAND_DISPATCH_RADIUS_DEP_KM = 5;
export const ERRAND_DISPATCH_RADIUS_DEST_KM = 5;
export const ERRAND_DISPATCH_ROUTE_PROXIMITY_KM = 2;

export const ERRAND_DISPATCH_RADIUS_DEP_M = ERRAND_DISPATCH_RADIUS_DEP_KM * 1000;
export const ERRAND_DISPATCH_RADIUS_DEST_M = ERRAND_DISPATCH_RADIUS_DEST_KM * 1000;
export const ERRAND_DISPATCH_ROUTE_PROXIMITY_M = ERRAND_DISPATCH_ROUTE_PROXIMITY_KM * 1000;

/** 1단계: 최대 온라인 기사 후보 수 */
export const ERRAND_DISPATCH_STAGE1_LIMIT = 50;

/** 배민식 제안 웨이브 — 동시 제안 기사 수 */
export const ERRAND_DISPATCH_OFFER_WAVE_SIZE = 3;

/**
 * 거절(reject)한 기사×listing 재제안 쿨다운 (ms).
 * createOfferWave / 클라이언트 ERRAND_AI_REJECT_REDISPATCH_MS 와 동일(2분).
 */
export const ERRAND_DISPATCH_REJECT_COOLDOWN_MS = 120_000;

/** 기사 GPS POST 서버 최소 간격 (ms) */
export const ERRAND_DRIVER_LOCATION_MIN_INTERVAL_MS = 15_000;

/** 근처 재배차 listing 스로틀 (ms) — 늦은 기사 발견 지연 완화 */
export const ERRAND_REDISPATCH_THROTTLE_MS = 20_000;

/** 온라인 위치 신선도 (ms) — BG에서 JS 타이머가  thrash/스로틀 되어도
 *  억울한 Stage1 탈락을 줄이기 위해 5분. Native FGS+캐시심박으로 유지. */
export const ERRAND_DRIVER_LOCATION_MAX_AGE_MS = 5 * 60 * 1000;

export const ERRAND_DISPATCH_OFFER_STATUS = {
  OFFERED: 'offered',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
  SUPERSEDED: 'superseded',
};

export const ERRAND_DISPATCH_RUN_STATUS = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};

export const ERRAND_DISPATCH_CANDIDATE_SOURCE = {
  NEARBY_ONLINE: 'nearby_online',
  ROUTE_PROXIMITY: 'route_proximity',
  DESTINATION_LINK: 'destination_link',
};
