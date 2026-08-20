/**
 * OSRM — 2단계 운행 중 동선 ↔ 신규 심부름 출발지 근접 판정
 */

import { requestRouteJson } from './errandRouteHttp.mjs';

function osrmBaseUrl() {
  return String(process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/$/, '');
}

/**
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {Promise<{ coordinates: [number, number][], distanceM: number, durationS: number } | null>}
 */
export async function fetchOsrmDrivingRoute(lat1, lng1, lat2, lng2) {
  const base = osrmBaseUrl();
  const url = `${base}/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`;
  try {
    /** 전역 fetch 는 IPv6 를 먼저 잡아 ETIMEDOUT — errandRouteHttp 가 IPv4 로 호출 */
    const res = await requestRouteJson({ url, timeoutMs: 8000 });
    if (!res) {
      console.warn('[errandOsrmRoute] request failed (network/timeout)');
      return null;
    }
    if (!res.ok) {
      console.warn('[errandOsrmRoute] HTTP', res.status);
      return null;
    }
    const data = res.data;
    const route = data?.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    /** @type {[number, number][]} */
    const coordinates = coords
      .map((c) => [Number(c[1]), Number(c[0])])
      .filter(([la, ln]) => Number.isFinite(la) && Number.isFinite(ln));
    if (coordinates.length < 2) return null;
    return {
      coordinates,
      distanceM: Number(route.distance) || 0,
      durationS: Number(route.duration) || 0,
    };
  } catch (e) {
    console.warn('[errandOsrmRoute] fetch failed', e?.message || e);
    return null;
  }
}

/**
 * GeoJSON LineString coordinates [[lng,lat],...] → WKT LINESTRING for PostGIS geography
 * @param {[number, number][]} latLngPoints [lat, lng]
 */
export function latLngLineToGeographyWkt(latLngPoints) {
  if (!Array.isArray(latLngPoints) || latLngPoints.length < 2) return null;
  const parts = latLngPoints.map(([lat, lng]) => `${lng} ${lat}`);
  return `SRID=4326;LINESTRING(${parts.join(',')})`;
}

/**
 * Haversine — OSRM 실패 시 직선 fallback (route = 2점 line)
 */
export function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * @param {import('pg').Pool} pool
 * @param {string | null | undefined} routeWkt
 * @param {number} pointLat
 * @param {number} pointLng
 * @param {number} maxM
 */
export async function isPointWithinMetersOfRoute(pool, routeWkt, pointLat, pointLng, maxM) {
  if (!pool || !routeWkt) return { hit: false, distanceM: null };
  const { rows } = await pool.query(
    `SELECT ST_Distance(
       ST_GeogFromText($1::text),
       ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography
     ) AS distance_m,
     ST_DWithin(
       ST_GeogFromText($1::text),
       ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography,
       $4
     ) AS within`,
    [routeWkt, pointLat, pointLng, maxM],
  );
  const distanceM = Number(rows[0]?.distance_m);
  return {
    hit: rows[0]?.within === true,
    distanceM: Number.isFinite(distanceM) ? distanceM : null,
  };
}
