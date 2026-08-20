import type { Banner } from '../../types';
import { assignStableUniqueBannerIds } from './bannerContactUtils';
import { adminNodeApiUrl } from '../api/adminNodeApi';
import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';
import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';

function headersForPublicBannerGet(): HeadersInit {
  return {
    Accept: 'application/json',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  };
}

async function fetchBannersUrl(url: string, headers: HeadersInit, signal?: AbortSignal): Promise<Banner[] | null> {
  const sep = url.includes('?') ? '&' : '?';
  const bustUrl = `${url}${sep}_=${Date.now()}`;
  const res = await fetch(bustUrl, { method: 'GET', headers, signal, cache: 'no-store' });
  if (!res.ok) return null;
  const data = (await res.json()) as { banners?: Banner[] };
  if (!Array.isArray(data.banners)) return null;
  return assignStableUniqueBannerIds(data.banners);
}

export type MobileBannerSaveResult = { ok: true } | { ok: false; status?: number; message: string };

function slotPath(position: 'top' | 'bottom'): string {
  return `/mobile-banners/${position}`;
}

async function putBannersUrl(
  url: string,
  headers: HeadersInit,
  banners: Banner[],
  signal?: AbortSignal,
): Promise<MobileBannerSaveResult> {
  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ banners }),
    signal,
  });
  if (res.ok) return { ok: true };
  let message = `HTTP ${res.status}`;
  try {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const j = (await res.json()) as { message?: string };
      if (j?.message) message = String(j.message);
    } else {
      const t = await res.text();
      if (t) message = t.slice(0, 400);
    }
  } catch {
    /* ignore */
  }
  if (res.status === 413) {
    message =
      '요청 본문이 너무 큽니다(413). 배너 이미지를 줄이거나 JPEG로 저장한 뒤 다시 시도하세요. 서버 Nginx client_max_body_size·Node express.json limit도 확인하세요.';
  }
  if (res.status === 401) {
    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';
  }
  return { ok: false, status: res.status, message };
}

async function fetchSlotBanners(position: 'top' | 'bottom', signal?: AbortSignal): Promise<Banner[] | null> {
  if (!isMemberSignupApiEnabled()) return null;
  try {
    const list = await fetchBannersUrl(adminNodeApiUrl(slotPath(position)), headersForPublicBannerGet(), signal);
    return list ? list.map((b) => ({ ...b, position })) : null;
  } catch {
    return null;
  }
}

export async function fetchMobileBannersMerged(signal?: AbortSignal): Promise<Banner[] | null> {
  const [top, bottom] = await Promise.all([fetchSlotBanners('top', signal), fetchSlotBanners('bottom', signal)]);
  if (top && bottom) return assignStableUniqueBannerIds([...top, ...bottom]);
  return null;
}

async function putSlotBanners(
  position: 'top' | 'bottom',
  list: Banner[],
  signal?: AbortSignal,
): Promise<MobileBannerSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  try {
    return await putBannersUrl(adminNodeApiUrl(slotPath(position)), buildNodeAdminHeaders(), list, signal);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function saveMobileBannersMerged(banners: Banner[], signal?: AbortSignal): Promise<MobileBannerSaveResult> {
  const top = banners
    .filter((b) => String(b.position ?? 'top').trim().toLowerCase() !== 'bottom')
    .map((b) => ({ ...b, position: 'top' as const }));
  const bottom = banners
    .filter((b) => String(b.position ?? '').trim().toLowerCase() === 'bottom')
    .map((b) => ({ ...b, position: 'bottom' as const }));

  const [rt, rb] = await Promise.all([putSlotBanners('top', top, signal), putSlotBanners('bottom', bottom, signal)]);
  if (rt.ok && rb.ok) return { ok: true };

  const parts: string[] = [];
  if (!rt.ok) parts.push(`상단 슬롯: ${rt.message}`);
  if (!rb.ok) parts.push(`하단 슬롯: ${rb.message}`);
  return { ok: false, status: rb.status ?? rt.status, message: parts.join(' · ') };
}
