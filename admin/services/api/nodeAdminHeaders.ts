/**
 * Node 관리자 API (`requireAdminApi`) 호출용 헤더.
 * PC 관리자 저장 API는 **관리자 Bearer**만 사용합니다. 회원 `ilkkun_access_token` 으로 대체하면 Node 가 401을 반환합니다.
 */

import { mergeNodeAdminAuthHeaders } from './adminBearerResolve';

function baseJsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

/** Bearer + `X-Ilkkun-Admin-Token` (Node `requireAdminApi` 와 동일 규칙) */
export function buildNodeAdminHeaders(): HeadersInit {
  const h = baseJsonHeaders();
  mergeNodeAdminAuthHeaders(h);
  return h;
}

/**
 * PUT/POST 등 Node 관리자 쓰기 — 항상 `buildNodeAdminHeaders()` (관리자 Bearer).
 * 예전 회원 JWT 폴백은 PC 관리자에서 잘못된 `Authorization` 으로 401만 유발해 제거했습니다.
 */
export function headersForNodeAdminWrite(): HeadersInit {
  return buildNodeAdminHeaders();
}
