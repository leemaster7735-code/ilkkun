/**
 * 서버 PostgreSQL address_cache + Naver Geocoding REST.
 * 클라이언트 SDK 직접 호출 대신 이 API를 우선 사용하면 API 비용이 줄어듭니다.
 */
import { fetchPublicApiJson } from '../api/publicApiFetch';
import { isGeocodableAddress, normalizeAddressForGeocode, stripNonGeocodableTokens } from './geocodeNormalize';

export type GeocodeApiResult = {
  lat: number;
  lng: number;
  cached?: boolean;
  verified?: boolean;
  query?: string;
  normalized?: string;
};

type GeocodeApiErrorBody = {
  message?: string;
  fallback?: string;
};

/** em dash·하이픈만 있는 placeholder — geocode API 호출 방지 */
export { isGeocodableAddress } from './geocodeNormalize';

/**
 * @returns 좌표 또는 서버 미설정·실패 시 null (호출측에서 SDK 폴백)
 */
export async function fetchGeocodeFromServer(address: string): Promise<GeocodeApiResult | null> {
  const q = stripNonGeocodableTokens(normalizeAddressForGeocode(address));
  if (!isGeocodableAddress(q)) return null;
  const path = `/geocode?address=${encodeURIComponent(q)}`;
  const data = await fetchPublicApiJson<GeocodeApiResult & GeocodeApiErrorBody>(path, {
    acceptStatuses: [400, 502, 503],
  });
  if (!data) return null;
  const lat = Number(data.lat);
  const lng = Number(data.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, cached: data.cached, verified: data.verified, query: data.query, normalized: data.normalized };
}
