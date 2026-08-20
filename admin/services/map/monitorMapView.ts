/**
 * 실시간관제 지도 — 강남구 초기 영역·가시 스팬(km)으로 뱃지 표시 여부 판단
 */

/** 강남구 행정구역 근사(남서~북동) — 초기 fitBounds용(네이버·OSM 공통, maxZoom 14로 구 일대가 들어오도록) */
export const MONITOR_GANGNAM_SW = { lat: 37.4635, lng: 127.0175 } as const;
export const MONITOR_GANGNAM_NE = { lat: 37.5295, lng: 127.071 } as const;

/** 강남역 일대 중심(초기 center 폴백) */
export const MONITOR_GANGNAM_CENTER = { lat: 37.4979, lng: 127.0276 } as const;

/** 실시간관제 기본 가시 거리(긴 변 기준 ≈300m) — 초기 fitBounds·뱃지 기준 축척 */
export const MONITOR_DEFAULT_VIEW_MAX_SPAN_KM = 0.3;

/**
 * 중심점 기준 정사각형에 가깝게 maxSpanKm(긴 변)이 되도록 SW/NE
 */
export function boundsForCenterMaxSpanKm(
  centerLat: number,
  centerLng: number,
  maxSpanKm: number,
): { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } } {
  const halfNs = maxSpanKm / 2 / 111;
  const halfEw = maxSpanKm / 2 / (111 * Math.cos((centerLat * Math.PI) / 180));
  return {
    sw: { lat: centerLat - halfNs, lng: centerLng - halfEw },
    ne: { lat: centerLat + halfNs, lng: centerLng + halfEw },
  };
}

/**
 * 네이버·Leaflet LatLngBounds 공통 — 가시 영역의 남북·동서 중 더 긴 쪽 길이(km)
 */
export function mapViewportMaxSpanKm(bounds: unknown): number {
  const b = bounds as {
    /** 네이버 LatLngBounds — 위경도는 SW/NE 사용 (getMin/getMax 는 Point 등이라 사용 금지) */
    getSW?: () => unknown;
    getNE?: () => unknown;
    getSouthWest?: () => unknown;
    getNorthEast?: () => unknown;
  } | null;
  if (!b) return 999;
  const mn = b.getSW?.() ?? b.getSouthWest?.();
  const mx = b.getNE?.() ?? b.getNorthEast?.();
  if (mn == null || mx == null) return 999;
  const lat1 = latOf(mn);
  const lat2 = latOf(mx);
  const lng1 = lngOf(mn);
  const lng2 = lngOf(mx);
  const latMid = (lat1 + lat2) / 2;
  const nsKm = Math.abs(lat2 - lat1) * 111;
  const ewKm = Math.abs(lng2 - lng1) * 111 * Math.cos((latMid * Math.PI) / 180);
  return Math.max(nsKm, ewKm);
}

function latOf(ll: unknown): number {
  const x = ll as { lat?: number | (() => number); y?: number | (() => number) };
  const v = x.lat ?? x.y;
  return typeof v === 'function' ? v() : Number(v ?? 0);
}

function lngOf(ll: unknown): number {
  const x = ll as { lng?: number | (() => number); x?: number | (() => number) };
  const v = x.lng ?? x.x;
  return typeof v === 'function' ? v() : Number(v ?? 0);
}

/**
 * 가시 영역 긴 변(km)이 이 값 이하일 때 HTML 뱃지 표시.
 * 네이버 키 없이 OSM만 쓰는 경우에도 샘플 확인이 되도록 여유 있게 둡니다.
 */
/** 넓게 축소해도 샘플·뱃지 확인 가능하도록 여유 있게 */
export const MONITOR_BADGE_SHOW_MAX_SPAN_KM = 72;

/**
 * 축척에 따라 뱃지 transform scale (줌 연동).
 * 가시 영역이 좁을수록(지도 확대·상세) 뱃지는 작게, 넓을수록(줌 아웃) 조금 키워 멀리서도 식별 가능하게.
 * (이전에는 span ≤ 300m 구간에서 스케일이 상수라 확대·축소해도 변화가 없었음.)
 */
export function monitorBadgeScaleFromViewportSpanKm(spanKm: number): number {
  if (!Number.isFinite(spanKm) || spanKm <= 0) return 0.65;
  const lo = 0.04;
  const hi = 18;
  const t = Math.max(0, Math.min(1, (spanKm - lo) / (hi - lo)));
  return 0.38 + t * 0.62;
}
