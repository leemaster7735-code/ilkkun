/**
 * 공개 GET `/api/errand/ai-dispatch-config` — PC 관리자 저장본을 로컬 스토어에 반영.
 * TTL·실패 폴백은 등록비(listingFeeApi) 동기화와 동일한 방식입니다.
 */

import { API_PATHS, type ErrandAiDispatchConfig } from '@ilkkun/api';
import { fetchPublicApiJson } from '../api/publicApiFetch';
import {
  getErrandAiDispatchConfig,
  setErrandAiDispatchConfig,
} from './errandAiDispatchConfigStore';

const DEFAULT_CONFIG_TTL_MS = 120_000;

let configMem: { atMs: number; config: ErrandAiDispatchConfig } | null = null;

/** GET 실패 시에도 TTL·다른 화면이 예외로 터지지 않도록 로컬(또는 기본값)로 메모리만 안정화 */
function armConfigMemFromLocalStorageOrDefaults(reason: string) {
  configMem = { atMs: Date.now(), config: getErrandAiDispatchConfig() };
  if (import.meta.env.DEV) {
    console.warn('[errand-ai-dispatch-config]', reason, '— using localStorage / defaults (no crash)');
  }
}

/**
 * @returns 서버(또는 프록시)에서 유효 JSON을 받아 스토어에 반영했으면 true
 */
export async function syncErrandAiDispatchConfigFromServer(opts?: {
  force?: boolean;
  ttlMs?: number;
}): Promise<boolean> {
  try {
    const ttl = opts?.ttlMs ?? DEFAULT_CONFIG_TTL_MS;
    if (!opts?.force && configMem && Date.now() - configMem.atMs < ttl) {
      return true;
    }
    const raw = await fetchPublicApiJson<unknown>(API_PATHS.MOBILE_ERRAND_AI_DISPATCH_CONFIG);
    if (!raw || typeof raw !== 'object') {
      armConfigMemFromLocalStorageOrDefaults('empty or invalid JSON');
      return false;
    }
    const inner = (raw as { config?: unknown }).config;
    if (!inner || typeof inner !== 'object') {
      armConfigMemFromLocalStorageOrDefaults('missing config field');
      return false;
    }
    const applied = setErrandAiDispatchConfig(inner);
    configMem = { atMs: Date.now(), config: applied };
    return true;
  } catch (e) {
    console.warn('[syncErrandAiDispatchConfigFromServer] failed', e);
    armConfigMemFromLocalStorageOrDefaults('exception');
    return false;
  }
}

export function clearErrandAiDispatchConfigCache(): void {
  configMem = null;
}
