/**
 * 개발용 목(mock) 지오코딩 — NCP 키 없이 캐시 동작만 확인할 때.
 * GEOCODE_DEV_MOCK=1 일 때만 사용. 좌표는 수도권 안의 결정적(seed) 값.
 * 운영에서는 절대 켜지 마세요(실제 좌표 아님).
 */

/** @returns {boolean} */
export function isGeocodeDevMockEnabled() {
  const v = String(process.env.GEOCODE_DEV_MOCK || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

/**
 * @param {string} query
 * @returns {{ lat: number, lng: number, query: string }}
 */
export function mockGeocodeCoords(query) {
  const s = String(query || 'fallback');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  const u1 = h / 0x1_0000_0000;
  const h2 = (Math.imul(h, 1103515245) + 12345) >>> 0;
  const u2 = h2 / 0x1_0000_0000;
  const lat = 37.42 + u1 * 0.28;
  const lng = 126.75 + u2 * 0.55;
  return { lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)), query };
}
