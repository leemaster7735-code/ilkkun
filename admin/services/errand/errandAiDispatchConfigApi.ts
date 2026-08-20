/**
 * Node `GET/PUT /api/errand/ai-dispatch-config` — PC 심부름 AI 자동배차 설정 ↔ 모바일 동기화.
 * 구조는 `services/listingFee/listingCategoryRulesApi.ts` 와 동일합니다.
 */

import {
  API_PATHS,
  ERRAND_AI_DISPATCH_CONFIG_DEFAULT,
  normalizeErrandAiDispatchConfig,
  type ErrandAiDispatchConfig,
} from '@ilkkun/api';
import { adminNodeApiUrl } from '../api/adminNodeApi';
import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';
import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';

function headersForPublicGet(): HeadersInit {
  return {
    Accept: 'application/json',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  };
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

function configFromApi(raw: unknown): ErrandAiDispatchConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const inner = (raw as { config?: unknown }).config ?? raw;
  if (!inner || typeof inner !== 'object') return null;
  return normalizeErrandAiDispatchConfig(inner);
}

export type ErrandAiDispatchConfigSaveResult =
  | { ok: true; config: ErrandAiDispatchConfig; updatedAtMs?: number }
  | { ok: false; status?: number; message: string };

export async function fetchErrandAiDispatchConfigFromServer(
  signal?: AbortSignal,
): Promise<ErrandAiDispatchConfig | null> {
  const url = withCacheBust(adminNodeApiUrl(API_PATHS.MOBILE_ERRAND_AI_DISPATCH_CONFIG));
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: headersForPublicGet(),
      signal,
      cache: 'no-store',
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const config = configFromApi(await res.json());
    if (res.ok && config) return config;
    if (res.status === 503 && config) return config;
    return null;
  } catch {
    return null;
  }
}

async function putConfigUrl(
  url: string,
  headers: HeadersInit,
  config: ErrandAiDispatchConfig,
  signal?: AbortSignal,
): Promise<ErrandAiDispatchConfigSaveResult> {
  const body = { config, updatedAtMs: Date.now() };
  const res = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  let message = `HTTP ${res.status}`;
  try {
    const j = (await res.json()) as { message?: string; config?: unknown; updatedAtMs?: unknown };
    if (res.ok && j.config) {
      const merged = configFromApi(j);
      return {
        ok: true,
        config: merged ?? config,
        updatedAtMs: typeof j.updatedAtMs === 'number' ? j.updatedAtMs : undefined,
      };
    }
    if (j?.message) message = String(j.message);
  } catch {
    /* */
  }
  if (res.status === 404) {
    message += ' — Nginx에서 /api/errand/ai-dispatch-config 가 Node로 가는지 확인하세요.';
  }
  if (res.status === 401) {
    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';
  }
  return { ok: false, status: res.status, message };
}

export async function putErrandAiDispatchConfigToServer(
  config: ErrandAiDispatchConfig,
  signal?: AbortSignal,
): Promise<ErrandAiDispatchConfigSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  try {
    return await putConfigUrl(
      adminNodeApiUrl(API_PATHS.MOBILE_ERRAND_AI_DISPATCH_CONFIG),
      buildNodeAdminHeaders(),
      normalizeErrandAiDispatchConfig(config),
      signal,
    );
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export { ERRAND_AI_DISPATCH_CONFIG_DEFAULT };
