/**
 * 심부름 AI 자동배차 설정 로컬 저장 — PC 관리자 저장본의 모바일 캐시.
 *
 * 등록기간 스토어(listingDurationStore)와 동일한 패턴(localStorage + subscribe).
 * 저장된 값이 없으면 계약 기본값(활성 · 3km · 30초)을 그대로 사용하므로
 * 관리자가 아무것도 저장하지 않아도 기존 하드코딩 동작과 100% 같습니다.
 */

import {
  ERRAND_AI_DISPATCH_CONFIG_DEFAULT,
  ERRAND_AI_DISPATCH_CONFIG_LOCAL_STORAGE_KEY,
  normalizeErrandAiDispatchConfig,
  type ErrandAiDispatchConfig,
} from '@ilkkun/api';

export type { ErrandAiDispatchConfig };
export { ERRAND_AI_DISPATCH_CONFIG_DEFAULT };

const STORAGE_KEY = ERRAND_AI_DISPATCH_CONFIG_LOCAL_STORAGE_KEY;
const CHANGE_EVENT = 'ilkkun-errand-ai-dispatch-config-changed';

export function defaultErrandAiDispatchConfig(): ErrandAiDispatchConfig {
  return { ...ERRAND_AI_DISPATCH_CONFIG_DEFAULT };
}

function readFromStorage(): ErrandAiDispatchConfig {
  if (typeof localStorage === 'undefined') return defaultErrandAiDispatchConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw == null || raw === '') return defaultErrandAiDispatchConfig();
    return normalizeErrandAiDispatchConfig(JSON.parse(raw) as unknown);
  } catch {
    return defaultErrandAiDispatchConfig();
  }
}

/**
 * 메모 — `useSyncExternalStore` 스냅샷으로 쓰이므로 값이 바뀌지 않는 한
 * **항상 같은 참조**를 돌려줘야 한다(무한 렌더 방지).
 */
let cached: ErrandAiDispatchConfig | null = null;

export function getErrandAiDispatchConfig(): ErrandAiDispatchConfig {
  if (!cached) cached = readFromStorage();
  return cached;
}

function sameConfig(a: ErrandAiDispatchConfig | null, b: ErrandAiDispatchConfig): boolean {
  return (
    !!a &&
    a.enabled === b.enabled &&
    a.radiusKm === b.radiusKm &&
    a.proposalTimeoutSec === b.proposalTimeoutSec
  );
}

export function setErrandAiDispatchConfig(next: unknown): ErrandAiDispatchConfig {
  const normalized = normalizeErrandAiDispatchConfig(next);
  if (sameConfig(cached, normalized)) return cached as ErrandAiDispatchConfig;
  cached = normalized;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    /* quota */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }
  return normalized;
}

export function isErrandAiDispatchEnabled(): boolean {
  return getErrandAiDispatchConfig().enabled;
}

export function getErrandAiDispatchRadiusKm(): number {
  return getErrandAiDispatchConfig().radiusKm;
}

export function getErrandAiProposalTimeoutSec(): number {
  return getErrandAiDispatchConfig().proposalTimeoutSec;
}

export function getErrandAiProposalTimeoutMs(): number {
  return getErrandAiProposalTimeoutSec() * 1000;
}

export function subscribeErrandAiDispatchConfig(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const h = (e?: Event) => {
    /** 다른 탭 storage 이벤트는 메모를 먼저 버려야 새 값이 읽힌다 */
    if (!e || e.type === 'storage') cached = null;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, h);
  window.addEventListener('storage', h);
  return () => {
    window.removeEventListener(CHANGE_EVENT, h);
    window.removeEventListener('storage', h);
  };
}
