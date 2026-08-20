/**
 * 물류 상세 지도 — 서버가 내려 준 `uiRouteCoordinates` 만 그린다.
 * 클라이언트에서 TMAP/OSRM 을 호출하지 않는다.
 */

export type LogisticsLatLng = { lat: number; lng: number };

export function parseUiRouteCoordinates(raw: unknown): LogisticsLatLng[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const out: LogisticsLatLng[] = [];
  for (const p of raw) {
    if (Array.isArray(p) && p.length >= 2) {
      const a = Number(p[0]);
      const b = Number(p[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (Math.abs(a) <= 90 && Math.abs(b) <= 180) out.push({ lat: a, lng: b });
      else if (Math.abs(b) <= 90 && Math.abs(a) <= 180) out.push({ lat: b, lng: a });
      continue;
    }
    if (p && typeof p === 'object') {
      const rec = p as Record<string, unknown>;
      const lat = Number(rec.lat ?? rec.latitude ?? rec.y);
      const lng = Number(rec.lng ?? rec.lon ?? rec.longitude ?? rec.x);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        out.push({ lat, lng });
      }
    }
  }
  return out.length >= 2 ? out : [];
}

export function uiRouteFingerprint(points: ReadonlyArray<LogisticsLatLng>): string {
  if (!points.length) return '';
  const a = points[0];
  const b = points[points.length - 1];
  return `${points.length}:${a.lat.toFixed(5)},${a.lng.toFixed(5)}|${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
}

function isValidLatLng(c: LogisticsLatLng | null | undefined): c is LogisticsLatLng {
  if (!c) return false;
  const lat = Number(c.lat);
  const lng = Number(c.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * 직선 보조선 — 서버 polyline 이 아니라 출발·도착 좌표만으로 클라이언트가 계산한다.
 */
export function buildStraightGuideEndpoints(
  origin: LogisticsLatLng | null | undefined,
  destination: LogisticsLatLng | null | undefined,
): [LogisticsLatLng, LogisticsLatLng] | null {
  if (!isValidLatLng(origin) || !isValidLatLng(destination)) return null;
  if (Math.abs(origin.lat - destination.lat) < 1e-7 && Math.abs(origin.lng - destination.lng) < 1e-7) {
    return null;
  }
  return [
    { lat: Number(origin.lat), lng: Number(origin.lng) },
    { lat: Number(destination.lat), lng: Number(destination.lng) },
  ];
}

/** 서버 TMAP/OSRM 도로망이 실제로 있을 때만 네비(도로) 선을 그린다. 2점 snap 은 도로망이 아님. */
export function hasServerNaviRoad(raw: unknown): boolean {
  return parseUiRouteCoordinates(raw).length >= 2;
}

/** 구인·구직 등 — 출발·도착 직선만 (네비 도로망 없음) */
export const STRAIGHT_ROUTE_STROKE = {
  weight: 3,
  opacity: 0.88,
  zIndex: 22,
} as const;

/** 직선 보조선 — 은은한 실버 점선, 실도로선 아래로 */
export const STRAIGHT_GUIDE_STROKE = {
  color: '#cbd5e1',
  weight: 1.5,
  opacity: 0.42,
  zIndex: 16,
} as const;

/** 실도로선 — 출발→도착 단일 색 (그라데이션 없음) */
export const TMAP_ROAD_STROKE = {
  casingColor: '#020617',
  casingWeight: 14,
  casingOpacity: 0.55,
  casingZIndex: 32,
  weight: 8,
  opacity: 1,
  zIndex: 38,
} as const;

/**
 * 출발·도착 마커 좌표에 동선 양 끝을 맞춘다. TMAP 스냅이 핀과 어긋나지 않게.
 */
export function snapUiRouteToEndpoints(
  road: ReadonlyArray<LogisticsLatLng>,
  origin: LogisticsLatLng | null | undefined,
  destination: LogisticsLatLng | null | undefined,
): LogisticsLatLng[] {
  if (!isValidLatLng(origin) || !isValidLatLng(destination)) {
    return Array.isArray(road) ? road.map((p) => ({ lat: p.lat, lng: p.lng })) : [];
  }
  const from = { lat: Number(origin.lat), lng: Number(origin.lng) };
  const to = { lat: Number(destination.lat), lng: Number(destination.lng) };
  if (!Array.isArray(road) || road.length < 2) {
    return [from, to];
  }
  const eps = 1e-6;
  const same = (a: LogisticsLatLng, b: LogisticsLatLng) =>
    Math.abs(a.lat - b.lat) < eps && Math.abs(a.lng - b.lng) < eps;
  const out = road.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));
  if (same(out[0], from)) out[0] = from;
  else out.unshift(from);
  const last = out[out.length - 1];
  if (same(last, to)) out[out.length - 1] = to;
  else out.push(to);
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const v = Number.parseInt(n.slice(0, 6), 16);
  if (!Number.isFinite(v)) return [34, 211, 238];
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function lerpHex(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}

export type GradientPathChunk = { path: LogisticsLatLng[]; color: string };

/** GPU 레이어 수를 묶기 위해 포인트를 소수 세그먼트로만 나눈다. */
export function chunkGradientPath(
  points: ReadonlyArray<LogisticsLatLng>,
  fromColor: string,
  toColor: string,
  maxChunks = 12,
): GradientPathChunk[] {
  if (points.length < 2) return [];
  const chunks = Math.min(maxChunks, points.length - 1);
  const last = points.length - 1;
  const out: GradientPathChunk[] = [];
  for (let i = 0; i < chunks; i++) {
    const start = Math.round((i * last) / chunks);
    const end = Math.round(((i + 1) * last) / chunks);
    if (end <= start) continue;
    const slice = points.slice(start, end + 1);
    if (slice.length < 2) continue;
    out.push({
      path: slice,
      color: lerpHex(fromColor, toColor, chunks <= 1 ? 1 : i / (chunks - 1)),
    });
  }
  return out;
}
