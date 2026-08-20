import type { Banner } from '../../types';

import { assignStableUniqueBannerIds } from './bannerContactUtils';
import { adminNodeApiUrl } from '../api/adminNodeApi';

import { buildNodeAdminHeaders } from '../api/nodeAdminHeaders';

/** Node `GET /api/mobile-page-banners` 는 인증 없음. Authorization 이 붙으면 CORS 프리플라이트가 생겨 일부 Nginx에서 실패할 수 있어 GET 전용으로 최소 헤더만 씁니다. */
function headersForPublicPageBannersGet(): HeadersInit {
  return {
    Accept: 'application/json',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
  };
}

function withCacheBustQuery(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

import { PAGE_AD_SLOT_KEYS, type PageAdSlotKey } from '../pageAds/pageAdConstants';

import { isMemberSignupApiEnabled } from '../admin/memberSignupApi';



export function emptyPageAdsMap(): Record<PageAdSlotKey, Banner[]> {

  const o = {} as Record<PageAdSlotKey, Banner[]>;

  for (const k of PAGE_AD_SLOT_KEYS) o[k] = [];

  return o;

}



function parsePageBannersPayload(data: { pages?: Record<string, Banner[]> }): Record<PageAdSlotKey, Banner[]> | null {

  if (!data.pages || typeof data.pages !== 'object') return null;

  const out = emptyPageAdsMap();

  for (const k of PAGE_AD_SLOT_KEYS) {

    const arr = Array.isArray(data.pages[k]) ? data.pages[k]! : [];

    const mapped = arr.map((b) => {
      const rawInquiry = (b as any).enableInquiryForm;
      const enableInquiryForm =
        rawInquiry === true ||
        rawInquiry === 1 ||
        String(rawInquiry).toLowerCase() === '1' ||
        String(rawInquiry).toLowerCase() === 'true' ||
        String(rawInquiry).toLowerCase() === 'yes';
      return { ...b, position: b.position === 'bottom' ? 'bottom' : 'top', enableInquiryForm };
    });

    out[k] = assignStableUniqueBannerIds(mapped);
  }

  return out;

}

/**
 * 슬롯 PUT 응답이 `pages` 일부 키만 포함할 때, 응답에 없는 슬롯은 `prev` 유지(다른 페이지 광고·UI가 비워지는 현상 방지).
 * `parsePageBannersPayload` 를 쓰지 않음 — 누락 키를 `[]`로 채우면 병합 목적이 깨짐.
 */
export function mergePartialPageAdsServerResponse(
  prev: Record<PageAdSlotKey, Banner[]>,
  partialPages: Partial<Record<PageAdSlotKey, Banner[]>> | undefined,
): Record<PageAdSlotKey, Banner[]> {
  if (!partialPages) return prev;
  /** 도메인에 소프트 삭제 플래그 없음 — 서버 배열 길이=삭제 반영 결과 */
  const out: Record<PageAdSlotKey, Banner[]> = { ...prev };
  for (const k of PAGE_AD_SLOT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(partialPages, k)) continue;
    const arr = partialPages[k]!;
    const mapped = arr.map((b) => {
      const rawInquiry = (b as any).enableInquiryForm;
      const enableInquiryForm =
        rawInquiry === true ||
        rawInquiry === 1 ||
        String(rawInquiry).toLowerCase() === '1' ||
        String(rawInquiry).toLowerCase() === 'true' ||
        String(rawInquiry).toLowerCase() === 'yes';
      return { ...b, position: b.position === 'bottom' ? 'bottom' : 'top', enableInquiryForm };
    });
    out[k] = assignStableUniqueBannerIds(mapped);
  }
  return out;
}

function warnIfSlotEchoCountMismatch(slot: PageAdSlotKey, sent: Banner[], returned: Banner[] | undefined): void {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV !== true) return;
  if (!returned || returned.length === sent.length) return;
  console.warn(
    `[pageAdsApi] PUT ${slot}: 서버가 돌려준 배너 수(${returned.length})와 전송 수(${sent.length})가 다릅니다. UI는 서버 패치 병합으로 맞춥니다.`,
  );
}



export async function fetchPageBannersMap(signal?: AbortSignal): Promise<Record<PageAdSlotKey, Banner[]> | null> {
  if (!isMemberSignupApiEnabled()) return null;
  const isAbort = (e: unknown) =>
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && e.name === 'AbortError');
  try {
    const res = await fetch(withCacheBustQuery(adminNodeApiUrl('/mobile-page-banners')), {
      method: 'GET',
      headers: headersForPublicPageBannersGet(),
      signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { pages?: Record<string, Banner[]> };
    return parsePageBannersPayload(data);
  } catch (e) {
    if (isAbort(e)) throw e;
    return null;
  }
}



export type PageAdsSaveResult =
  | { ok: true; pages?: Record<PageAdSlotKey, Banner[]>; pagesPatch?: Partial<Record<PageAdSlotKey, Banner[]>> }
  | { ok: false; status?: number; message: string };



async function putPageBannersMapUrl(

  url: string,

  headers: HeadersInit,

  map: Record<PageAdSlotKey, Banner[]>,

  signal?: AbortSignal,

): Promise<PageAdsSaveResult> {

  const res = await fetch(url, {

    method: 'PUT',

    headers,

    body: JSON.stringify({ pages: map }),

    signal,

  });

  const ctOk = res.headers.get('content-type') || '';

  if (res.ok) {
    if (ctOk.includes('application/json')) {
      try {
        const j = (await res.json()) as { ok?: unknown; message?: string };
        if (j && typeof j === 'object' && j.ok === false) {
          return {
            ok: false,
            status: res.status,
            message: j.message ? String(j.message) : '서버가 저장을 거부했습니다.',
          };
        }
      } catch {
        /* 본문 없음·비 JSON */
      }
    }
    return { ok: true };
  }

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

  if (res.status === 404) {

    message +=

      ' — Nginx에서 /api/mobile-page-banners 가 Node(8888)로 가는지 확인하세요. 기본 location /api/ 만 있으면 Spring 으로 가 저장이 실패합니다.';

  }

  if (res.status === 413) {

    message =

      '요청 본문이 너무 큽니다(413). 이미지 용량을 줄이거나(JPEG 권장), nginx client_max_body_size·Node ILKKUN_JSON_BODY_LIMIT_MB 를 확인하세요.';

  }

  if (res.status === 401) {

    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';

  }

  return { ok: false, status: res.status, message };

}

async function putPageBannersSlotUrl(

  url: string,

  headers: HeadersInit,

  slot: PageAdSlotKey,

  list: Banner[],

  signal?: AbortSignal,

): Promise<PageAdsSaveResult> {

  const res = await fetch(url, {

    method: 'PUT',

    headers,

    body: JSON.stringify({ banners: list }),

    signal,

  });

  if (res.ok) {

    try {

      const data = (await res.json()) as {
        ok?: unknown;
        message?: string;
        pages?: Record<string, Banner[]>;
      };

      if (data && typeof data === 'object' && data.ok === false) {
        return {
          ok: false,
          status: res.status,
          message: data.message ? String(data.message) : '서버가 저장을 거부했습니다.',
        };
      }

      if (!data.pages || typeof data.pages !== 'object') return { ok: true };

      const pagesPatch: Partial<Record<PageAdSlotKey, Banner[]>> = {};

      for (const k of PAGE_AD_SLOT_KEYS) {

        if (!Object.prototype.hasOwnProperty.call(data.pages, k)) continue;

        const raw = data.pages[k];

        const arr = Array.isArray(raw) ? raw : [];

        pagesPatch[k] = arr.map((b) => ({ ...b, position: b.position === 'bottom' ? 'bottom' : 'top' }));

      }

      if (Object.prototype.hasOwnProperty.call(pagesPatch, slot)) {
        warnIfSlotEchoCountMismatch(slot, list, pagesPatch[slot]);
      }

      return Object.keys(pagesPatch).length > 0 ? { ok: true, pagesPatch } : { ok: true };

    } catch {

      return { ok: true };

    }

  }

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

  if (res.status === 404) {

    message +=

      ' — Nginx·Node에 PUT /api/mobile-page-banners/:slot 경로가 반영됐는지 확인하세요.';

  }

  if (res.status === 413) {

    message =

      '요청 본문이 너무 큽니다(413). 이미지를 JPEG로 줄이거나 nginx client_max_body_size 를 확인하세요.';

  }

  if (res.status === 401) {

    message += ' — VITE_ADMIN_API_BEARER 가 서버 ILKKUN_ADMIN_TOKEN 과 일치하는지 확인하세요.';

  }

  return { ok: false, status: res.status, message };

}

/** Node에 슬롯 전용 라우트가 없을 때(구버전) — PUT 전체 맵으로 폴백 */
function isSlotSaveRouteMissing(r: PageAdsSaveResult): boolean {
  if (r.ok) return false;
  if (r.status === 404) return true;
  return /cannot\s+put|cannot\s+post/i.test(r.message || '');
}

/**
 * 구 Node(슬롯 PUT 없음) 폴백: 전체 맵 PUT은 서버 `DELETE scope=page` 후 재삽입이라
 * 클라이언트의 빈 슬롯이 다른 페이지 데이터를 지웁니다. 반드시 서버에서 최신 맵을 읽은 뒤
 * 해당 슬롯만 덮어씁니다.
 */
async function savePageBannersMapFallbackFromServer(
  slot: PageAdSlotKey,
  list: Banner[],
  signal?: AbortSignal,
): Promise<PageAdsSaveResult> {
  const remote = await fetchPageBannersMap(signal);
  if (!remote) {
    return {
      ok: false,
      message:
        '슬롯 전용 저장 경로가 없어 전체 맵 저장으로 넘어가야 하는데, 서버에서 현재 광고를 불러오지 못했습니다. 다른 페이지 광고를 지우지 않기 위해 저장을 중단했습니다. [전체 새로고침]으로 목록을 불러온 뒤 다시 시도하거나, Node에 PUT /api/mobile-page-banners/:slotKey 를 배포해 주세요.',
    };
  }
  const safeMerged: Record<PageAdSlotKey, Banner[]> = { ...remote, [slot]: list };
  return savePageBannersMap(safeMerged, signal);
}

/**
 * 한 슬롯만 저장(본문 작음) — 서버가 DB 전체 맵에 merge.
 * `_mergedFullMap` 은 예전 폴백용이었으며 더 이상 전체 PUT에 쓰이지 않습니다(빈 맵으로 타 슬롯 삭제 방지).
 */
export async function savePageBannersSlot(
  slot: PageAdSlotKey,
  list: Banner[],
  _mergedFullMap: Record<PageAdSlotKey, Banner[]>,
  signal?: AbortSignal,
): Promise<PageAdsSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  const enc = encodeURIComponent(slot);
  try {
    const r0 = await putPageBannersSlotUrl(
      adminNodeApiUrl(`/mobile-page-banners/${enc}`),
      buildNodeAdminHeaders(),
      slot,
      list,
      signal,
    );
    if (r0.ok) return r0;
    if (isSlotSaveRouteMissing(r0)) {
      return savePageBannersMapFallbackFromServer(slot, list, signal);
    }
    return r0;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}



export async function savePageBannersMap(
  map: Record<PageAdSlotKey, Banner[]>,
  signal?: AbortSignal,
): Promise<PageAdsSaveResult> {
  if (!isMemberSignupApiEnabled()) {
    return { ok: false, message: '관리자 API(VITE_ADMIN_API_BASE_URL 등)가 설정되지 않았습니다.' };
  }
  try {
    return await putPageBannersMapUrl(adminNodeApiUrl('/mobile-page-banners'), buildNodeAdminHeaders(), map, signal);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

