import {
  buildAddressCacheKey,
  buildGeocodeQueryCandidates,
  normalizeAddressForGeocode,
} from './addressGeocodeNormalize.mjs';
import { geocodeWithNaverCandidates, readNaverGeocodeCredentials } from './naverGeocodeServer.mjs';
import { isGeocodeDevMockEnabled, mockGeocodeCoords } from './devMockGeocode.mjs';

/**
 * @param {import('pg').Pool} pool
 * @param {string} cacheKey
 * @returns {Promise<{ lat: number, lng: number, queryText: string } | null>}
 */
export async function lookupAddressCache(pool, cacheKey) {
  const key = String(cacheKey || '').trim();
  if (!key) return null;
  const { rows } = await pool.query(
    `SELECT lat, lng, query_text
       FROM address_cache
      WHERE cache_key = $1
      LIMIT 1`,
    [key],
  );
  const row = rows?.[0];
  if (!row) return null;
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, queryText: String(row.query_text || '') };
}

/**
 * @param {import('pg').Pool} pool
 * @param {string} cacheKey
 */
export async function bumpAddressCacheHit(pool, cacheKey) {
  await pool.query(
    `UPDATE address_cache
        SET hit_count = hit_count + 1,
            last_hit_at = now(),
            updated_at = now()
      WHERE cache_key = $1`,
    [cacheKey],
  );
}

/**
 * @param {import('pg').Pool} pool
 * @param {{ cacheKey: string, queryText: string, lat: number, lng: number }} row
 */
export async function upsertAddressCache(pool, { cacheKey, queryText, lat, lng }) {
  const key = String(cacheKey || '').trim();
  if (!key || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  await pool.query(
    `INSERT INTO address_cache (cache_key, query_text, lat, lng, provider, hit_count, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'naver', 0, now(), now())
     ON CONFLICT (cache_key) DO UPDATE SET
       query_text = EXCLUDED.query_text,
       lat = EXCLUDED.lat,
       lng = EXCLUDED.lng,
       provider = EXCLUDED.provider,
       updated_at = now()`,
    [key, String(queryText || ''), lat, lng],
  );
}

/**
 * DB 캐시 → (miss) Naver REST → DB 저장.
 * AI·수동 배차 공통: 클라이언트·관리자·서버 모두 이 함수 경유 권장.
 *
 * @param {import('pg').Pool | null | undefined} pool
 * @param {string} address
 * @returns {Promise<{ lat: number, lng: number, cached: boolean, query: string }>}
 */
export async function resolveGeocodeCoords(pool, address) {
  const normalized = normalizeAddressForGeocode(address);
  if (!normalized) {
    throw new Error('주소가 비어 있거나 정규화 후 검색할 문자열이 없습니다.');
  }
  if (!pool) {
    throw new Error('PostgreSQL pool required for geocode cache');
  }

  const candidates = buildGeocodeQueryCandidates(normalized);

  for (const q of candidates) {
    const key = buildAddressCacheKey(q);
    const hit = await lookupAddressCache(pool, key);
    if (hit) {
      void bumpAddressCacheHit(pool, key).catch((e) => {
        console.warn('[address_cache] bump hit failed', e?.message || e);
      });
      return { lat: hit.lat, lng: hit.lng, cached: true, query: q };
    }
  }

  const useMock = isGeocodeDevMockEnabled() && !readNaverGeocodeCredentials();
  const api = useMock
    ? mockGeocodeCoords(candidates[0])
    : await geocodeWithNaverCandidates(candidates);
  const keysToSave = new Set([
    buildAddressCacheKey(api.query),
    buildAddressCacheKey(normalized),
  ]);
  for (const key of keysToSave) {
    await upsertAddressCache(pool, {
      cacheKey: key,
      queryText: api.query,
      lat: api.lat,
      lng: api.lng,
    });
  }
  return { lat: api.lat, lng: api.lng, cached: false, query: api.query, mock: useMock };
}
