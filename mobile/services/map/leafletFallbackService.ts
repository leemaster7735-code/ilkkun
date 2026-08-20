/**
 * Leaflet + OpenStreetMap 폴백 - 도메인 제한 없이 로컬에서 지도 표시
 * 네이버 지도 대신 로컬에서 쓸 때 사용
 */

import { normalizeAddressForGeocode } from './mapService';
import {
  buildFutureBalloonMarkerHtml,
  routeEndpointBalloonDimensions,
  routeEndpointBalloonOpts,
} from './futureBalloonMapMarker.mjs';
import L from 'leaflet';
import type { Map } from 'leaflet';

export interface MapCoords {
  lat: number;
  lng: number;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

/** Leaflet 기본 마커 아이콘 경로 수정 (Vite/webpack 빌드 대응) */
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

/** 서울 기본 좌표 (역삼역 인근) - 주소 변환 실패 시 폴백 */
const SEOUL_FALLBACK: MapCoords = { lat: 37.5012, lng: 127.0396 };

async function tryNominatim(query: string): Promise<MapCoords | null> {
  const res = await fetch(
    `${NOMINATIM_URL}?format=json&q=${encodeURIComponent(query)}&limit=1`,
    { headers: { Accept: 'application/json', 'User-Agent': 'IlkkunMobile/1.0' } }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.length) return null;
  const [first] = data;
  return { lat: parseFloat(first.lat), lng: parseFloat(first.lon) };
}

/** OpenStreetMap Nominatim으로 주소 → 좌표 변환 (한국 주소 지원 강화) */
export const geocodeAddress = async (address: string): Promise<MapCoords> => {
  const trimmed = normalizeAddressForGeocode(address);
  if (!trimmed) return SEOUL_FALLBACK;

  const queries: string[] = [
    `Republic of Korea, ${trimmed}`,
    trimmed,
  ];
  // 시/도 구 군 동 수준만 추출해 시도 (예: "서울 강남구 역삼동 강남대로 123 1층" → "서울 강남구 역삼동")
  const parts = trimmed.split(/\s+/);
  if (parts.length > 3) {
    const simplified = parts.slice(0, 3).join(' ');
    if (!queries.includes(simplified)) queries.push(`Republic of Korea, ${simplified}`);
  }

  for (const q of queries) {
    try {
      const coords = await tryNominatim(q);
      if (coords) return coords;
    } catch {
      continue;
    }
  }

  return SEOUL_FALLBACK;
};

/**
 * 주소 → 좌표 (실패 시 null). 심부름 거리 등에 사용 — 잘못된 동일 좌표(서울 폴백)를 넣지 않음.
 */
export async function tryGeocodeAddress(address: string): Promise<MapCoords | null> {
  const trimmed = normalizeAddressForGeocode(address);
  if (!trimmed) return null;

  const queries: string[] = [`Republic of Korea, ${trimmed}`, trimmed];
  const parts = trimmed.split(/\s+/);
  if (parts.length > 3) {
    const simplified = parts.slice(0, 3).join(' ');
    if (!queries.includes(simplified)) queries.push(`Republic of Korea, ${simplified}`);
  }

  for (const q of queries) {
    try {
      const coords = await tryNominatim(q);
      if (coords) return coords;
    } catch {
      continue;
    }
  }
  return null;
}

/** Leaflet 지도 + 마커 초기화 (모달 내 레이아웃 대응) */
export const initLeafletMap = (
  container: HTMLElement,
  coords: MapCoords,
  zoom: number = 15
): Map => {
  // 컨테이너에 명시적 크기 보장 (Leaflet 필수)
  container.style.minHeight = container.style.minHeight || '180px';
  container.style.height = container.style.height || '200px';

  const map = L.map(container, { preferCanvas: false }).setView([coords.lat, coords.lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19,
  }).addTo(map);

  L.marker([coords.lat, coords.lng]).addTo(map);

  // 모달/탭 전환 후 크기 재계산 (지도가 보이지 않는 현상 방지)
  setTimeout(() => map.invalidateSize(), 100);
  setTimeout(() => map.invalidateSize(), 400);

  return map;
};

/** 맵 핀 — 출발/도착 반투명 흰 말풍선 (naverMapService SSOT 와 동일) */
const createPinIconHtml = (role: 'from' | 'to', customLabel?: string) => {
  const kind = role === 'from' ? 'departure' : 'destination';
  const opts = routeEndpointBalloonOpts(kind, {
    title: customLabel ?? (kind === 'departure' ? '출발지' : '도착지'),
  });
  const html = buildFutureBalloonMarkerHtml(opts);
  const dim = routeEndpointBalloonDimensions();
  return L.divIcon({
    html,
    className: '',
    iconSize: [dim.w, dim.h],
    iconAnchor: [dim.anchorX, dim.anchorY],
  });
};

/** 미래형 방향지시등 애니메이션: 끊김 없는 부드러운 흐름 (최소 opacity 유지) */
function injectRouteArrowStyles(container: HTMLElement): void {
  if (container.querySelector('#match-route-arrow-styles')) return;
  const style = document.createElement('style');
  style.id = 'match-route-arrow-styles';
  style.textContent = `
    @keyframes arrowFlash {
      0% { opacity: 0.78; transform: scale(0.96); }
      20% { opacity: 0.92; transform: scale(1.02); }
      40% { opacity: 1; transform: scale(1.04); }
      60% { opacity: 1; transform: scale(1.04); }
      80% { opacity: 0.92; transform: scale(1.02); }
      100% { opacity: 0.78; transform: scale(0.96); }
    }
    .match-route-arrow-wrap { display: flex; align-items: center; justify-content: center; contain: layout style; }
    .match-route-arrow-wrap .match-route-arrow-inner {
      display: flex !important;
      align-items: center;
      justify-content: center;
      animation-timing-function: cubic-bezier(0.35,0,0.25,1);
      image-rendering: crisp-edges;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
    }
  `;
  container.appendChild(style);
}

/** 출발→도착 방향 각도(도). ChevronsRight(오른쪽)가 도착지 방향을 가리키도록 */
function getBearing(from: MapCoords, to: MapCoords): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const geoBearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return (geoBearing + 270) % 360;
}

/** 방향지시등 색: 매칭 신청자 개인=진한 파란, 기업=amber (미래형 글로우) */
const ROUTE_ARROW_COLORS = {
  seeker: { primary: '#1d4ed8', glow: 'rgba(29,78,216,0.6)', dark: '#1e40af' },
  posting: { primary: '#f59e0b', glow: 'rgba(245,158,11,0.6)', dark: '#d97706' },
} as const;

const ARROW_FLASH_DURATION = 1.6;
const ARROW_DELAY_STEP = 0.06;
/** 픽셀 간격: 촘촘하게 배치해 끊어짐 없이 이어지는 흐름 */
const ARROW_PIXEL_SPACING = 12;

let _arrowGradId = 0;
/** 미래형 방향지시등: 세련된 헤드라이트 스타일 화살표 (개인=진한 파란, 기업=amber) */
function createRouteArrowIcon(
  applicantType: 'seeker' | 'posting',
  bearingDeg: number,
  index: number,
  _totalArrows: number,
  phaseOffsetSec: number
): L.DivIcon {
  const uid = `arrow${++_arrowGradId}`;
  const c = ROUTE_ARROW_COLORS[applicantType];
  const delay = ((index * ARROW_DELAY_STEP - phaseOffsetSec) % ARROW_FLASH_DURATION + ARROW_FLASH_DURATION) % ARROW_FLASH_DURATION;
  return L.divIcon({
    html: `
      <div class="match-route-arrow-wrap" style="transform:rotate(${bearingDeg}deg)">
        <div class="match-route-arrow-inner" style="animation:arrowFlash ${ARROW_FLASH_DURATION}s ease-in-out infinite;animation-delay:${delay}s">
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;transform:rotate(180deg);transform-origin:13px 9px;isolation:isolate">
            <defs>
              <linearGradient id="${uid}-g" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stop-color="${c.primary}" stop-opacity="0.6"/>
                <stop offset="50%" stop-color="${c.primary}" stop-opacity="1"/>
                <stop offset="100%" stop-color="${c.dark}" stop-opacity="0.8"/>
              </linearGradient>
            </defs>
            <path d="M2 9 L12 2 L22 9 L12 16 Z" fill="url(#${uid}-g)" stroke="rgba(255,255,255,0.5)" stroke-width="0.8"/>
            <path d="M8 9 L14 5 L20 9 L14 13 Z" fill="rgba(255,255,255,0.4)"/>
          </svg>
        </div>
      </div>
    `,
    className: 'match-route-arrow-wrap',
    iconSize: [26, 18],
    iconAnchor: [13, 9],
  });
}

export type MatchPinLabels = { from: string; to: string };

/**
 * 출발지(개인)·도착지(기업) 핀 + 화살표. 방향은 항상 개인→기업, 색상은 매칭 신청자(applicantType)에 따라 파란/황금.
 * fromCoords=개인 위치, toCoords=기업 위치로 호출해야 함.
 * pinLabels — 매칭 화면 등에서 '내 위치' / '근무지' 등 커스텀 라벨
 */
export const initLeafletMapWithRoute = (
  container: HTMLElement,
  fromCoords: MapCoords,
  toCoords: MapCoords,
  fromType: 'seeker' | 'posting',
  toType: 'seeker' | 'posting',
  pinLabels?: MatchPinLabels
): Map => {
  container.style.minHeight = container.style.minHeight || '320px';
  container.style.height = container.style.height || '350px';

  const center = {
    lat: (fromCoords.lat + toCoords.lat) / 2,
    lng: (fromCoords.lng + toCoords.lng) / 2,
  };
  const map = L.map(container, { preferCanvas: false }).setView([center.lat, center.lng], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19,
  }).addTo(map);

  L.marker([fromCoords.lat, fromCoords.lng], { icon: createPinIconHtml('from', pinLabels?.from) }).addTo(map);
  L.marker([toCoords.lat, toCoords.lng], { icon: createPinIconHtml('to', pinLabels?.to) }).addTo(map);

  const applicantType = toType;
  injectRouteArrowStyles(container);
  const arrowLayer = L.layerGroup().addTo(map);

  function updateRouteArrows(): void {
    const fromPoint = map.latLngToContainerPoint(fromCoords);
    const toPoint = map.latLngToContainerPoint(toCoords);
    const dx = toPoint.x - fromPoint.x;
    const dy = toPoint.y - fromPoint.y;
    const pixelLength = Math.sqrt(dx * dx + dy * dy);
    let numArrows = Math.round(pixelLength / ARROW_PIXEL_SPACING);
    numArrows = Math.max(10, Math.min(120, numArrows));

    const phaseOffsetSec = (Date.now() / 1000) % ARROW_FLASH_DURATION;

    arrowLayer.clearLayers();
    const bearing = getBearing(fromCoords, toCoords);
    for (let i = 0; i < numArrows; i++) {
      const t = (i + 0.5) / numArrows;
      const lat = fromCoords.lat + (toCoords.lat - fromCoords.lat) * t;
      const lng = fromCoords.lng + (toCoords.lng - fromCoords.lng) * t;
      L.marker([lat, lng], {
        icon: createRouteArrowIcon(applicantType, bearing, i, numArrows, phaseOffsetSec),
      }).addTo(arrowLayer);
    }
  }

  map.on('zoomend', updateRouteArrows);

  const bounds = L.latLngBounds(
    [fromCoords.lat, fromCoords.lng],
    [toCoords.lat, toCoords.lng]
  );
  map.fitBounds(bounds, { padding: [40, 40] });

  setTimeout(() => {
    map.invalidateSize();
    updateRouteArrows();
  }, 100);
  setTimeout(() => {
    map.invalidateSize();
    updateRouteArrows();
  }, 450);

  return map;
};

let _monGradId = 0;
/** 실시간관제용: 미래형 핀 아이콘 (상점=amber, 개인=cyan) — 스페리컬·그라디언트·글로우·아이콘 */
export const createMonitorPinIcon = (role: 'store' | 'member', label?: string) => {
  const uid = `m${++_monGradId}`;
  const isStore = role === 'store';
  const primary = isStore ? '#f59e0b' : '#1d4ed8';
  const dark = isStore ? '#d97706' : '#1e40af';
  const glow = isStore ? 'rgba(245,158,11,0.5)' : 'rgba(29,78,216,0.5)';
  const text = label || (isStore ? '상점' : '개인');
  const iconSvg = isStore
    ? '<rect x="8" y="4" width="12" height="14" rx="1" fill="white"/><rect x="10" y="1" width="8" height="4" rx="0.5" fill="rgba(255,255,255,0.9)"/>'
    : '<circle cx="14" cy="8" r="2.5" fill="white"/><path d="M9 14h10v5c0 0.8-0.7 1.5-1.5 1.5h-7c-0.8 0-1.5-0.7-1.5-1.5v-5z" fill="white"/>';
  return L.divIcon({
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;position:relative;filter:drop-shadow(0 3px 10px rgba(0,0,0,0.4))">
        <div style="
          background:linear-gradient(135deg,${primary} 0%,${dark} 100%);
          color:rgba(255,255,255,0.98);
          font-size:7px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;
          padding:2px 6px;border-radius:4px;white-space:nowrap;max-width:80px;overflow:hidden;text-overflow:ellipsis;
          border:1px solid rgba(255,255,255,0.3);
          box-shadow:0 0 8px ${glow},inset 0 1px 0 rgba(255,255,255,0.2);
          margin-bottom:1px;z-index:1;
        ">${escapeHtml(text)}</div>
        <svg width="28" height="36" viewBox="0 0 28 36" style="display:block">
          <defs>
            <linearGradient id="mon-grad-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${primary}"/>
              <stop offset="100%" stop-color="${dark}"/>
            </linearGradient>
          </defs>
          <path d="M14 0L28 10v3c0 10-14 23-14 23S0 23 0 13v-3L14 0z" fill="url(#mon-grad-${uid})" stroke="rgba(255,255,255,0.5)" stroke-width="1.2"/>
          <g transform="translate(2,4)">${iconSvg}</g>
        </svg>
      </div>
    `,
    className: '',
    iconSize: [72, 54],
    iconAnchor: [36, 51],
  });
};
function escapeHtml(s: string): string {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

export interface MonitorMarkerInput {
  lat: number;
  lng: number;
  type: 'store' | 'member';
  label?: string;
  detail?: string;
}

/**
 * 실시간관제: 상점·개인회원 다중 마커만 표시 (경로 화살표 없음).
 * 매칭 페이지와 동일한 Leaflet+OSM 타일, 상점=황금/개인=파란 핀.
 */
export const initLeafletMapMultiMarker = (
  container: HTMLElement,
  markers: MonitorMarkerInput[],
  options?: { minZoom?: number; defaultZoom?: number }
): Map => {
  // Leaflet은 컨테이너가 높이 0이면 타일을 그리지 않음. PC관리자 레이아웃에서 높이가 늦게 잡힐 수 있으므로 최소 높이 강제
  const minPx = 320;
  if (!container.style.minHeight || container.offsetHeight < minPx) {
    container.style.minHeight = `${minPx}px`;
  }
  if (!container.style.height || container.offsetHeight < minPx) {
    container.style.height = container.style.height || '400px';
  }

  const valid = markers.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
  const defaultCenter: MapCoords = { lat: 37.5012, lng: 127.0396 };
  const center = valid.length
    ? {
        lat: valid.reduce((s, m) => s + m.lat, 0) / valid.length,
        lng: valid.reduce((s, m) => s + m.lng, 0) / valid.length,
      }
    : defaultCenter;
  const zoom = options?.defaultZoom ?? (valid.length <= 1 ? 14 : 12);

  const map = L.map(container, { preferCanvas: false }).setView([center.lat, center.lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19,
    minZoom: options?.minZoom ?? 8,
  }).addTo(map);

  valid.forEach((m) => {
    L.marker([m.lat, m.lng], { icon: createMonitorPinIcon(m.type, m.label) }).addTo(map);
  });

  if (valid.length >= 2) {
    const bounds = L.latLngBounds(
      valid.map((m) => [m.lat, m.lng] as [number, number])
    );
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }

  // PC관리자 등 레이아웃이 늦게 잡힐 때 컨테이너 크기 변경 후 지도가 다시 그려지도록
  setTimeout(() => map.invalidateSize(), 100);
  setTimeout(() => map.invalidateSize(), 400);
  setTimeout(() => map.invalidateSize(), 800);
  return map;
};
