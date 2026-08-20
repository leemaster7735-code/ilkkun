/**
 * 서버가 이탈 재계산한 자동차 동선 — 화면은 구독만 한다.
 */

import { parseUiRouteCoordinates, uiRouteFingerprint, type LogisticsLatLng } from '../map/logisticsDualRoute';

export type ErrandLiveRoute = {
  listingId: string;
  coordinates: LogisticsLatLng[];
  atMs: number;
};

const byListing = new Map<string, ErrandLiveRoute>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

export function setErrandLiveRoute(
  listingId: string,
  coordinates: unknown,
): void {
  const id = String(listingId || '').trim();
  const pts = parseUiRouteCoordinates(coordinates);
  if (!id || pts.length < 2) return;
  const prev = byListing.get(id);
  if (prev && uiRouteFingerprint(prev.coordinates) === uiRouteFingerprint(pts)) return;
  byListing.set(id, { listingId: id, coordinates: pts, atMs: Date.now() });
  emit();
}

export function getErrandLiveRoute(listingId: string | null | undefined): ErrandLiveRoute | null {
  const id = String(listingId || '').trim();
  if (!id) return null;
  return byListing.get(id) || null;
}

export function getErrandLiveRouteVersion(): number {
  return version;
}

export function subscribeErrandLiveRoute(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getErrandLiveRouteServerSnapshot(): number {
  return 0;
}
