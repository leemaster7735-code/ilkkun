/**
 * 심부름 AI 자동배차 거리 — 현위치 → 출발지 직선거리 이내만 배차.
 * (기사가 출발지 근처일 때 그 건을 제안. 동일 오래된 건을 인근 기사 전원에게 순차 제안.)
 *
 * 실제 반경은 PC 관리자 설정(`errandAiDispatchConfigStore`)을 따르며,
 * 관리자가 저장한 값이 없으면 기본값 3km 로 기존과 동일하게 동작한다.
 */

import { isErrandOriginListingRow } from './errandMatchHistoryRules.mjs';
import { getErrandAiDispatchRadiusKm } from './errandAiDispatchConfigStore';

/**
 * 기본 반경(km) — 관리자 미설정 시 적용되는 값.
 * @deprecated 실제 반경은 `getErrandAiDispatchRadiusKm()` (관리자 설정)을 사용하세요.
 */
export const ERRAND_AI_AUTO_DISPATCH_RADIUS_KM = 3;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function getErrandDestinationLatLng(job: unknown): { lat: number; lng: number } | null {
  const j = job as Record<string, unknown>;
  const lat = Number(j.errandDestinationLat ?? j.dest_lat ?? j.destLat);
  const lng = Number(j.errandDestinationLng ?? j.dest_lng ?? j.destLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

/** 심부름 출발지 좌표(등록 시 저장된 값). */
export function getErrandDepartureLatLng(job: unknown): { lat: number; lng: number } | null {
  const j = job as Record<string, unknown>;
  const lat = Number(
    j.errandDepartureLat ?? j.dep_lat ?? j.depLat ?? j.departureLat ?? j.latitude,
  );
  const lng = Number(
    j.errandDepartureLng ?? j.dep_lng ?? j.depLng ?? j.departureLng ?? j.longitude,
  );
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

export function getJobListingLatLng(job: unknown): { lat: number; lng: number } | null {
  const j = job as Record<string, unknown>;
  const lat = Number(j.latitude);
  const lng = Number(j.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export function isErrandListingEligibleForAiGeo(job: unknown): boolean {
  const j = job as Record<string, unknown>;
  if (!isErrandOriginListingRow(j)) return false;
  const st = String(j.status || '');
  if (st === '매칭완료' || st === '매칭확정') return false;
  const es = String(j.errandStatus || '');
  if (es === 'matched' || es === 'completed') return false;
  return true;
}

export function distanceKmErrandDepartureToViewer(
  job: unknown,
  viewer: { lat: number; lng: number } | null | undefined,
): number | null {
  if (!viewer) return null;
  const dep = getErrandDepartureLatLng(job);
  if (!dep) return null;
  return haversineKm(dep.lat, dep.lng, viewer.lat, viewer.lng);
}

export function distanceKmErrandDestinationToViewer(
  job: unknown,
  viewer: { lat: number; lng: number } | null | undefined,
): number | null {
  if (!viewer) return null;
  const dest = getErrandDestinationLatLng(job);
  if (!dest) return null;
  return haversineKm(dest.lat, dest.lng, viewer.lat, viewer.lng);
}

/**
 * 현위치 → 출발지 직선거리 ≤ radiusKm 이면 true.
 * `radiusKm` 생략 시 관리자 설정값(미설정이면 3km)을 사용한다.
 * 출발지 인근 기사가 동일(오래된) 건을 함께 받을 수 있다.
 */
export function isErrandDepartureWithinAiRadiusOfViewer(
  job: unknown,
  viewer: { lat: number; lng: number } | null | undefined,
  radiusKm?: number,
): boolean {
  const limit = Number.isFinite(radiusKm) ? Number(radiusKm) : getErrandAiDispatchRadiusKm();
  const d = distanceKmErrandDepartureToViewer(job, viewer);
  return d !== null && d <= limit;
}

/** @deprecated 출발지 반경으로 위임 */
export function isErrandDestinationWithinAiRadiusOfViewer(
  job: unknown,
  viewer: { lat: number; lng: number } | null | undefined,
  radiusKm?: number,
): boolean {
  return isErrandDepartureWithinAiRadiusOfViewer(job, viewer, radiusKm);
}

/** 배차 큐용 — 등록 시각(오래된 순). 없으면 id 문자열. */
export function errandAiListingAgeMs(job: unknown): number {
  const j = job as Record<string, unknown>;
  const candidates = [
    j.listingReceivedAt,
    j.createdAt,
    j.created_at,
    j.errandRegisteredAt,
    j.updatedAt,
  ];
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c) && c > 0) return c;
    const s = String(c || '').trim();
    if (!s) continue;
    const n = Number(s);
    if (Number.isFinite(n) && n > 1e11) return n;
    const parsed = Date.parse(s);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.MAX_SAFE_INTEGER;
}

/** 오래된 원글이 앞 — 동일 시각이면 id 오름차순 */
export function sortErrandJobsOldestFirst<T extends Record<string, unknown>>(
  jobs: ReadonlyArray<T>,
): T[] {
  return [...jobs].sort((a, b) => {
    const da = errandAiListingAgeMs(a);
    const db = errandAiListingAgeMs(b);
    if (da !== db) return da - db;
    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
}
