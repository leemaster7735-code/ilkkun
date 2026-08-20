import { getMemberAdminApiBase } from '../admin/memberSignupApi';

/** Node REST 베이스 — 다른 관리자 API와 동일 (`getMemberAdminApiBase` + `/api`) */
export function getAdminNodeApiBase(): string {
  return `${getMemberAdminApiBase().replace(/\/$/, '')}/api`;
}

/**
 * Node API 전체 URL.
 * path 예: `/mobile-banners/top`, `/admin/jobs/x`, `/mobile-page-banners`
 */
export function adminNodeApiUrl(path: string): string {
  let p = String(path || '').trim();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.startsWith('/api/')) p = p.slice(4);
  return `${getAdminNodeApiBase()}${p}`;
}
