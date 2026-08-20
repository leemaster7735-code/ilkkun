/**
 * 사진·파일 URL (API/추후 파일 전용 서버)
 *
 * - 절대 URL(https://, data:, blob:) 은 그대로 둡니다.
 * - 상대 경로(`/uploads/...`)는 공개 베이스 앞에 붙입니다.
 * - 베이스: localStorage `ilkkun_asset_base` → Vite `VITE_PUBLIC_ASSET_BASE_URL` → API와 동일 호스트( /api 제거 )
 *
 * 배너 JSON의 `/banners/...` 는 프론트 public 정적 파일이므로 `resolveBannerImageSrc` 에서 Vite BASE_URL 을 씁니다.
 */
import { getApiBaseUrl } from './apiConfig';
import { sharpMobileMediaUrl } from '../media/sharpMobileMedia';

const ABSOLUTE_RX = /^(?:https?:|data:|blob:|\/\/)/i;

function stripTrailingSlash(s: string): string {
  return s.replace(/\/$/, '');
}

function apiOriginFromApiBase(): string {
  try {
    const api = getApiBaseUrl();
    const u = new URL(api);
    return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ''}`;
  } catch {
    return '';
  }
}

/**
 * 사용자 업로드·API가 내려주는 파일의 공개 오리진 (파일 전용 서버 분리 시 여기만 바꾸면 됨)
 */
export function getPublicAssetBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const ls = localStorage.getItem('ilkkun_asset_base');
    if (ls && ls.trim()) return stripTrailingSlash(ls.trim());
  }
  const v = (import.meta as any).env?.VITE_PUBLIC_ASSET_BASE_URL as string | undefined;
  if (v && String(v).trim()) return stripTrailingSlash(String(v).trim());
  return apiOriginFromApiBase();
}

/**
 * 백엔드가 저장한 상대 경로 또는 절대 URL → 브라우저에서 로드 가능한 문자열
 */
export function resolveBackendMediaUrl(raw: string | undefined | null): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (ABSOLUTE_RX.test(s)) return s;
  if (s.startsWith('//') && typeof window !== 'undefined') {
    return `${window.location.protocol}${s}`;
  }
  const base = getPublicAssetBaseUrl();
  const path = s.startsWith('/') ? s : `/${s}`;
  if (!base) return path;
  return `${base}${path}`;
}

/** 목록 카드용 CDN 리사이즈 쿼리 — data:/blob: URL 은 그대로 */
export function appendListingCardImageParams(raw: string): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('data:') || value.startsWith('blob:')) return value;
  return `${value}${value.includes('?') ? '&' : '?'}auto=format&fit=crop&w=560&q=78`;
}

/** 상세 모달용 CDN 리사이즈 쿼리 — data:/blob: URL 은 그대로 */
export function appendDetailModalImageParams(raw: string): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('data:') || value.startsWith('blob:')) return value;
  return `${value}${value.includes('?') ? '&' : '?'}auto=format&fit=crop&w=1600&q=95`;
}

/** resolveBackendMediaUrl + placeholder URL 선명도 보정 */
export function resolveSharpBackendMediaUrl(
  raw: string | undefined | null,
  opts?: { displayPx?: number },
): string {
  return sharpMobileMediaUrl(resolveBackendMediaUrl(raw), opts);
}

const VITE_BASE = String((import.meta as any).env?.BASE_URL || '/').replace(/\/?$/, '');

/**
 * 모바일 배너 JSON: `/banners/...` 는 Vite public, 그 외 상대 경로는 백엔드 미디어로 처리
 */
export function resolveBannerImageSrc(raw: string): string {
  try {
    const s = String(raw ?? '').trim();
    if (!s) return '';
    if (ABSOLUTE_RX.test(s)) return s;
    if (s.startsWith('/banners/')) {
      return `${VITE_BASE}${s}`;
    }
    return resolveBackendMediaUrl(s);
  } catch {
    return '';
  }
}
