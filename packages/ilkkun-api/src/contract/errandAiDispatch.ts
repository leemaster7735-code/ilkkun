/**
 * 심부름 AI 자동배차 설정 — PC 관리자 저장본 ↔ 모바일 동기화 단일 소스.
 *
 * 기본값은 Stage1 fallback(`ERRAND_DISPATCH_RADIUS_DEP_KM` 5km) · 제안 응답 30초 · 자동배차 활성과 **동일**해야 합니다.
 * 관리자가 아무것도 저장하지 않은 상태에서 기존 동작이 바뀌면 안 됩니다.
 *
 * Node 서버(.mjs 는 TS 를 import 하지 못함) 사본:
 * `mobile/server/lib/errand/errandAiDispatchConfigUtils.mjs`
 */

export type ErrandAiDispatchConfig = {
  /** false 이면 모바일 AI 자동배차 토글·스캔이 모두 중지됩니다. */
  enabled: boolean;
  /** 현위치 → 심부름 출발지 직선거리 허용 반경(km). 1~50, 0.5 단위(소수 1자리) */
  radiusKm: number;
  /** AI 제안 모달 응답 제한 시간(초). 10~180 정수 */
  proposalTimeoutSec: number;
};

export const ERRAND_AI_DISPATCH_CONFIG_DEFAULT: ErrandAiDispatchConfig = {
  enabled: true,
  radiusKm: 5,
  proposalTimeoutSec: 30,
};

export const ERRAND_AI_DISPATCH_RADIUS_KM_MIN = 1 as const;
export const ERRAND_AI_DISPATCH_RADIUS_KM_MAX = 50 as const;
export const ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN = 10 as const;
export const ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX = 180 as const;

/** PC·모바일 웹 브라우저 localStorage (동일 origin 공유 시) */
export const ERRAND_AI_DISPATCH_CONFIG_LOCAL_STORAGE_KEY =
  'ilkkun_errand_ai_dispatch_config_v1' as const;

/** `GET /api/errand/ai-dispatch-config` 응답 */
export type ErrandAiDispatchConfigPayload = {
  config: ErrandAiDispatchConfig;
  /** 서버 수정 시각(ms). 앱 캐시 무효화용 */
  updatedAtMs?: number;
};

export function clampErrandAiDispatchRadiusKm(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm;
  const rounded = Math.round(n * 10) / 10;
  return Math.min(
    ERRAND_AI_DISPATCH_RADIUS_KM_MAX,
    Math.max(ERRAND_AI_DISPATCH_RADIUS_KM_MIN, rounded),
  );
}

export function clampErrandAiDispatchProposalTimeoutSec(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec;
  return Math.min(
    ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX,
    Math.max(ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN, Math.round(n)),
  );
}

/** 범위 밖·형식 오류는 기본값으로 되돌립니다(저장 전·후 양쪽에서 사용). */
export function normalizeErrandAiDispatchConfig(raw: unknown): ErrandAiDispatchConfig {
  const src =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const inner =
    src.config && typeof src.config === 'object' && !Array.isArray(src.config)
      ? (src.config as Record<string, unknown>)
      : src;
  const enabledRaw = inner.enabled;
  return {
    enabled: typeof enabledRaw === 'boolean' ? enabledRaw : ERRAND_AI_DISPATCH_CONFIG_DEFAULT.enabled,
    radiusKm: clampErrandAiDispatchRadiusKm(inner.radiusKm),
    proposalTimeoutSec: clampErrandAiDispatchProposalTimeoutSec(inner.proposalTimeoutSec),
  };
}
