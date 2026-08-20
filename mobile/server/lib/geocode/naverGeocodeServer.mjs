const DEFAULT_GEOCODE_URL = 'https://naveropenapi.apigw.ntruss.com/map-geocode/v2/geocode';
import { pickPreferredGeocodeItemIndex } from './addressGeocodeNormalize.mjs';

/**
 * @returns {{ clientId: string, clientSecret: string } | null}
 */
export function readNaverGeocodeCredentials() {
  const clientId = String(
    process.env.NAVER_MAP_NCP_CLIENT_ID ||
      process.env.NCP_MAP_CLIENT_ID ||
      process.env.VITE_NAVER_MAP_NCP_CLIENT_ID ||
      '',
  ).trim();
  const clientSecret = String(
    process.env.NAVER_MAP_NCP_CLIENT_SECRET || process.env.NCP_MAP_CLIENT_SECRET || '',
  ).trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/**
 * @param {unknown} item
 * @returns {{ lat: number, lng: number } | null}
 */
export function parseNaverGeocodePoint(item) {
  const it = item && typeof item === 'object' ? item : {};
  const p = it.point;
  if (p != null && typeof p === 'object') {
    const x = typeof p.x === 'number' ? p.x : parseFloat(String(p.x));
    const y = typeof p.y === 'number' ? p.y : parseFloat(String(p.y));
    if (Number.isFinite(x) && Number.isFinite(y)) return { lat: y, lng: x };
  }
  if (it.x != null && it.y != null) {
    const lng = parseFloat(String(it.x));
    const lat = parseFloat(String(it.y));
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

/**
 * @param {unknown} body
 * @returns {unknown[]}
 */
export function extractNaverGeocodeAddresses(body) {
  const r = body && typeof body === 'object' ? body : {};
  const v2 = r.v2 && typeof r.v2 === 'object' ? r.v2 : null;
  const v2addr = v2?.addresses;
  if (Array.isArray(v2addr) && v2addr.length) return v2addr;
  const top = r.addresses;
  if (Array.isArray(top) && top.length) return top;
  const items = r.result?.items;
  if (Array.isArray(items) && items.length) return items;
  return [];
}

/**
 * @param {string} query
 * @returns {Promise<{ lat: number, lng: number, query: string }>}
 */
export async function geocodeAddressWithNaverApi(query) {
  const creds = readNaverGeocodeCredentials();
  if (!creds) {
    throw new Error('NAVER_MAP_NCP_CLIENT_ID/NAVER_MAP_NCP_CLIENT_SECRET not configured');
  }
  const base = String(process.env.NAVER_GEOCODE_API_URL || DEFAULT_GEOCODE_URL).trim();
  const url = `${base}?query=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'X-NCP-APIGW-API-KEY-ID': creds.clientId,
      'X-NCP-APIGW-API-KEY': creds.clientSecret,
    },
  });
  const text = await res.text();
  /** @type {unknown} */
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    const msg =
      (body && typeof body === 'object' && 'errorMessage' in body && String(body.errorMessage)) ||
      (body && typeof body === 'object' && 'message' in body && String(body.message)) ||
      `HTTP ${res.status}`;
    throw new Error(`Naver geocode HTTP ${res.status}: ${msg}`);
  }
  const status = body?.status ?? body?.v2?.status;
  if (status && status !== 'OK' && status !== 200) {
    throw new Error(`Naver geocode status: ${String(status)}`);
  }
  const addresses = extractNaverGeocodeAddresses(body);
  const preferredIdx = pickPreferredGeocodeItemIndex(addresses, query, (row) => !!parseNaverGeocodePoint(row));
  if (preferredIdx >= 0) {
    const coords = parseNaverGeocodePoint(addresses[preferredIdx]);
    if (coords) return { ...coords, query };
  }
  throw new Error(`Naver geocode: no lot-matched coordinates for "${query}"`);
}

/**
 * 클라이언트 SDK 와 동일한 후보 query 순서로 REST 지오코딩.
 * @param {string[]} candidates
 * @returns {Promise<{ lat: number, lng: number, query: string }>}
 */
export async function geocodeWithNaverCandidates(candidates) {
  /** @type {Error | null} */
  let lastErr = null;
  for (const q of candidates) {
    try {
      return await geocodeAddressWithNaverApi(q);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr || new Error('Geocode failed for all candidate queries');
}
