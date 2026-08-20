/**
 * 네이버 지도 geocoder — 주소 → 위경도 (모바일 naverMapService와 동일한 응답 파싱)
 * 우선 Node `/api/geocode` (PostgreSQL 캐시) → 실패 시 브라우저 SDK.
 */
import {
  buildGeocodeQueryCandidates,
  normalizeAddressForGeocode,
  pickPreferredGeocodeItemIndex,
} from '@ilkkun/geocode-normalize';
import { getApiBaseUrl } from '../api/getApiBaseUrl';

export interface MapCoords {
  lat: number;
  lng: number;
}

function parseGeocodePoint(item: unknown): MapCoords | null {
  const it = item as { point?: { x?: unknown; y?: unknown }; x?: unknown; y?: unknown };
  const p = it?.point;
  if (p != null && typeof p === 'object') {
    const x = typeof p.x === 'number' ? p.x : parseFloat(String(p.x));
    const y = typeof p.y === 'number' ? p.y : parseFloat(String(p.y));
    if (Number.isFinite(x) && Number.isFinite(y)) return { lat: y, lng: x };
  }
  if (it?.x != null && it?.y != null) {
    const lng = parseFloat(String(it.x));
    const lat = parseFloat(String(it.y));
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

function extractGeocodeItems(response: unknown): unknown[] {
  const r = response as {
    result?: { items?: unknown[] };
    v2?: { addresses?: unknown[] };
    addresses?: unknown[];
  };
  const items = r?.result?.items;
  if (Array.isArray(items) && items.length) return items;
  const v2addr = r?.v2?.addresses;
  if (Array.isArray(v2addr) && v2addr.length) return v2addr;
  const top = r?.addresses;
  if (Array.isArray(top) && top.length) return top;
  return [];
}

function isGeocodeStatusOk(
  status: unknown,
  response: unknown,
  Status: { OK?: unknown; ERROR?: unknown },
): boolean {
  if (status === Status.OK) return true;
  if (status === 200 || status === 'OK') return true;
  const vs = (response as { v2?: { status?: unknown } })?.v2?.status;
  if (vs === 'OK' || (vs as { name?: string })?.name === 'ok' || (vs as { code?: number })?.code === 0) return true;
  if (status === Status.ERROR) return false;
  return false;
}

/** 지오코딩 실패 시 주소 시드 기반 근사 좌표(수도권) */
export function approximateCoordsFromSeed(seedAddress: string): MapCoords {
  const s = normalizeAddressForGeocode(seedAddress) || 'fallback';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  const u1 = h / 0x1_0000_0000;
  const h2 = (Math.imul(h, 1103515245) + 12345) >>> 0;
  const u2 = h2 / 0x1_0000_0000;
  const lat = 37.42 + u1 * 0.28;
  const lng = 126.75 + u2 * 0.55;
  return { lat, lng };
}

export async function geocodeAddressToCoords(address: string): Promise<MapCoords> {
  const normalized = normalizeAddressForGeocode(address);
  const candidates = buildGeocodeQueryCandidates(normalized || address);
  const queryList = candidates.length ? candidates : [normalized || String(address || '').trim()].filter(Boolean);
  if (!queryList.length) return approximateCoordsFromSeed(address);

  for (const query of queryList) {
    try {
      const base = getApiBaseUrl().replace(/\/$/, '');
      const res = await fetch(`${base}/geocode?address=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as { lat?: unknown; lng?: unknown };
        const lat = Number(data.lat);
        const lng = Number(data.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
      }
    } catch {
      /* SDK 폴백 */
    }
  }

  const naver = (window as unknown as { naver?: { maps?: { Service?: { geocode?: unknown; Status?: unknown } } } }).naver;
  if (!naver?.maps?.Service?.geocode) return approximateCoordsFromSeed(address);

  const Service = naver.maps.Service as {
    geocode: (opts: unknown, cb: (s: unknown, r: unknown) => void) => void;
    Status: { OK?: unknown; ERROR?: unknown };
  };

  for (const query of queryList) {
    const sdkResult = await new Promise<MapCoords | null>((resolve) => {
      const finishQuery = (status: unknown, response: unknown, alreadyTriedQuery: boolean) => {
        if (!isGeocodeStatusOk(status, response, Service.Status)) {
          if (!alreadyTriedQuery) {
            Service.geocode({ query } as unknown, (s2, r2) => finishQuery(s2, r2, true));
            return;
          }
          resolve(null);
          return;
        }
        const items = extractGeocodeItems(response);
        if (!items.length && !alreadyTriedQuery) {
          Service.geocode({ query } as unknown, (s2, r2) => finishQuery(s2, r2, true));
          return;
        }
        const idx = pickPreferredGeocodeItemIndex(items, query, (it) => parseGeocodePoint(it) != null);
        if (idx >= 0) {
          const c = parseGeocodePoint(items[idx]);
          if (c) {
            resolve(c);
            return;
          }
        }
        for (const it of items) {
          const c = parseGeocodePoint(it);
          if (c) {
            resolve(c);
            return;
          }
        }
        resolve(null);
      };
      Service.geocode({ address: query } as unknown, (status, response) => finishQuery(status, response, false));
    });
    if (sdkResult) return sdkResult;
  }

  return approximateCoordsFromSeed(address);
}
