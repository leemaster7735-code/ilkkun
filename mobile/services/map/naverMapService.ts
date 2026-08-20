/**
 * ??????????? ?????Maps JavaScript API v3 (+ geocoder ?????)
 * @see https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=...&submodules=geocoder
 *
 * ?? VITE_NAVER_MAP_NCP_CLIENT_ID (API Gateway ?????Client ID = X-NCP-APIGW-API-KEY-ID)
 *     ?? ??index.html ??: window.__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__
 * Client Secret(X-NCP-APIGW-API-KEY)?? ???????? ???? ????
 */

import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { getMobileErrandAiGpsMinMs } from '../../constants/mobileTiming';
import { fetchGeocodeFromServer } from './geocodeApi';
import {
  buildGeocodeQueryCandidates,
  normalizeAddressForGeocode,
  pickPreferredGeocodeItemIndex,
  shouldPreferFreshGeocodeForAddress,
  stripNonGeocodableTokens,
} from './geocodeNormalize';
import {
  buildFutureBalloonInfoHtml,
  buildRouteEndpointInfoHtml,
  createFutureBalloonMarkerElement,
  routeEndpointBalloonDimensions,
  routeEndpointBalloonOpts,
} from './futureBalloonMapMarker.mjs';
import {
  buildStraightGuideEndpoints,
  hasServerNaviRoad,
  parseUiRouteCoordinates,
  snapUiRouteToEndpoints,
  STRAIGHT_GUIDE_STROKE,
  STRAIGHT_ROUTE_STROKE,
  TMAP_ROAD_STROKE,
  type LogisticsLatLng,
} from './logisticsDualRoute';

declare global {
  interface Window {
    naver: any;
    __ILKKUN_NAVER_MAP_NCP_CLIENT_ID__?: string;
  }
}

const NAVER_MAPS_SCRIPT_SEL = 'script[src*="oapi.map.naver.com/openapi/v3/maps.js"]';

/** SDK????????? ??????? ??*/
export const MAP_API_INTEGRATION_FAILED = 'API ??????????????.';

/** NCP ?? ??Web ?????URL??? ?????? ???????SDK? ?????? ??????. */
export function getNaverMapsWebServiceOriginHint(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.location.origin;
  } catch {
    return '';
  }
}

function getNaverMapsRecommendedOrigins(): string[] {
  const out = new Set<string>();
  const runtimeOrigin = getNaverMapsWebServiceOriginHint();
  if (runtimeOrigin) out.add(runtimeOrigin);
  // Capacitor/Android WebView ??NCP ??Web ?????URL??? ?????????? ????SDK? ????????
  // ??????https://??????? APK??????????????? ??? ????????.
  out.add('https://localhost');
  out.add('http://localhost');
  out.add('capacitor://localhost');
  out.add('ionic://localhost');
  return Array.from(out);
}

function maskMapClientId(clientId: string): string {
  const v = String(clientId || '').trim();
  if (!v) return '(empty)';
  if (v.length <= 4) return `${v[0] ?? ''}***`;
  return `${v.slice(0, 2)}***${v.slice(-2)}`;
}

function buildNaverMapsScriptUrl(clientId: string, cacheBust: boolean): string {
  const u = new URL('https://oapi.map.naver.com/openapi/v3/maps.js');
  u.searchParams.set('ncpClientId', clientId);
  u.searchParams.set('submodules', 'geocoder');
  if (cacheBust) u.searchParams.set('_ts', String(Date.now()));
  return u.toString();
}

export function formatMapUserError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (!msg || msg === 'undefined') return MAP_API_INTEGRATION_FAILED;
  const origins = getNaverMapsRecommendedOrigins();
  const originHint = origins.length > 0 ? origins.join(', ') : '';
  const ncp =
    originHint.length > 0
      ? `\n\n??????????? ?????Maps ??Application??? ???????? ??Web ?????URL????????? ??????????? ????????).\n?? capacitor://localhost, ionic://localhost, https://localhost, https://????????mobile\n??? ??? ????? ${originHint}\nAndroid ??????? applicationId ?? ?????? ?????`
      : '';
  return `${MAP_API_INTEGRATION_FAILED}\n\n???: ${msg}${ncp}`;
}

export const ILKKUN_MAP_BUILD_TAG = 'naver-ncp:v16-pillar-rounded';

export {
  buildGeocodeQueryCandidates,
  isGeocodableAddress,
  normalizeAddressForGeocode,
  shouldPreferFreshGeocodeForAddress,
  stripNonGeocodableTokens,
} from './geocodeNormalize';

function clearMapContainer(container: HTMLElement): void {
  container.innerHTML = '';
}

/** naver.maps.Map 인스턴스·DOM 슬롯 완전 해제 — 모달 닫힘·탭 전환 시 발열 방지 */
function destroyNaverMapInstance(map: unknown, container: HTMLElement): void {
  try {
    (map as { destroy?: () => void })?.destroy?.();
  } catch {
    /* ignore */
  }
  clearMapContainer(container);
}

function getNaverNcpClientId(): string {
  if (typeof window !== 'undefined') {
    const runtime = window.__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__;
    if (typeof runtime === 'string' && runtime.trim().length > 0) return runtime.trim();
  }
  const fromDefine =
    typeof __ILKKUN_NAVER_MAP_CLIENT_ID_BUILD__ === 'string' ? __ILKKUN_NAVER_MAP_CLIENT_ID_BUILD__.trim() : '';
  if (fromDefine) return fromDefine;
  const key = import.meta.env.VITE_NAVER_MAP_NCP_CLIENT_ID;
  return typeof key === 'string' && key.trim().length > 0 ? key.trim() : '';
}

function scheduleMapRelayout(map: { relayout?: () => void } | null | undefined): void {
  if (!map) return;
  if ((map as any).__ilkkunMapDragging) {
    scheduleNaverMapContainerRelayoutOnMapIdle(map);
    return;
  }
  const until = (map as any).__ilkkunDeferContainerRelayoutUntil as number | undefined;
  if (typeof until === 'number' && Date.now() < until) {
    scheduleNaverMapContainerRelayoutOnMapIdle(map);
    return;
  }
  const once = () => {
    tryNaverMapRelayoutAfterContainerChange(map);
  };
  if (typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(() => {
      requestAnimationFrame(once);
    });
  } else {
    window.setTimeout(once, 0);
  }
}

/**
 * ?????? ?? `relayout()`???????? ????????????????????????.
 * ??? ????? ?????? ??? ???? ?????? ??idle ???? ??????????? ??? defer.
 */
/** ???? relayout ?? ??????, zoom_changed ?? defer ??????? ????????? ????????????? ???????????? ??? ?????????? */
const NAVER_MAP_DEFER_CONTAINER_RELAYOUT_MS = 680;
const NAVER_MAP_ZOOM_CHANGED_DEBOUNCE_MS = 280;

function attachNaverMapRelayoutGestureGuard(map: any): void {
  if (!map || map.__ilkkunRelayoutGestureGuard) return;
  map.__ilkkunRelayoutGestureGuard = true;
  const EV = (window as any).naver?.maps?.Event;
  if (!EV) return;
  const bumpDefer = () => {
    try {
      map.__ilkkunDeferContainerRelayoutUntil = Date.now() + NAVER_MAP_DEFER_CONTAINER_RELAYOUT_MS;
    } catch {
      /* ignore */
    }
  };
  const onDragStart = () => {
    try {
      map.__ilkkunMapDragging = true;
    } catch {
      /* ignore */
    }
    bumpDefer();
  };
  const onDragEnd = () => {
    try {
      map.__ilkkunMapDragging = false;
    } catch {
      /* ignore */
    }
    bumpDefer();
  };
  /** zoom_changed ???????????????????? ???????? ?????? defer ?? */
  const onZoomChangedDebounced = () => {
    try {
      const prev = map.__ilkkunZoomBumpTimer as number | null | undefined;
      if (prev != null) window.clearTimeout(prev);
    } catch {
      /* ignore */
    }
    try {
      map.__ilkkunZoomBumpTimer = window.setTimeout(() => {
        try {
          map.__ilkkunZoomBumpTimer = null;
        } catch {
          /* ignore */
        }
        bumpDefer();
      }, NAVER_MAP_ZOOM_CHANGED_DEBOUNCE_MS);
    } catch {
      bumpDefer();
    }
  };
  try {
    EV.addListener(map, 'zoom_changed', onZoomChangedDebounced);
  } catch {
    /* ignore */
  }
  try {
    EV.addListener(map, 'dragstart', onDragStart);
  } catch {
    /* ignore */
  }
  try {
    EV.addListener(map, 'dragend', onDragEnd);
  } catch {
    /* ignore */
  }
}

/** ResizeObserver?orientation???? ????? ????????? ??? ???? ??????? ???? */
export function tryNaverMapRelayoutAfterContainerChange(
  map: { relayout?: () => void } | null | undefined,
): void {
  if (!map) return;
  if ((map as any).__ilkkunMapDragging) return;
  const until = (map as any).__ilkkunDeferContainerRelayoutUntil as number | undefined;
  if (typeof until === 'number' && Date.now() < until) return;
  try {
    map.relayout?.();
  } catch {
    /* ignore */
  }
}

/**
 * ???????????relayout ?????? map idle ???????(?? ??? ???).
 * ????? ????? ??????????? ??????????????.
 */
export function scheduleNaverMapContainerRelayoutOnMapIdle(
  map: { relayout?: () => void } | null | undefined,
): void {
  if (!map) return;
  const m = map as any;
  if (m.__ilkkunIdleRelayoutPending) return;
  m.__ilkkunIdleRelayoutPending = true;
  const naver = (window as any).naver;
  const EV = naver?.maps?.Event;
  const kick = () => {
    m.__ilkkunIdleRelayoutPending = false;
    tryNaverMapRelayoutAfterContainerChange(map);
  };
  if (!EV) {
    window.setTimeout(kick, NAVER_MAP_DEFER_CONTAINER_RELAYOUT_MS);
    return;
  }
  let listener: unknown;
  const finish = () => {
    try {
      if (listener != null) EV.removeListener(listener);
    } catch {
      /* ignore */
    }
    listener = undefined;
    window.setTimeout(kick, 80);
  };
  try {
    listener = EV.addListener(map, 'idle', finish);
  } catch {
    window.setTimeout(kick, NAVER_MAP_DEFER_CONTAINER_RELAYOUT_MS);
  }
}

/**
 * ???????WebView ?? ????????? `window.innerHeight`????? ?? ??? ?? ???????? * ???????? relayout ???????????????????? ??.
 * `resize` ?????? ??????????, true ??? scheduleNaverMapContainerRelayoutOnMapIdle ?????? ???.
 */
let _ilkkunMapResizeLastInnerW = 0;
let _ilkkunMapResizeLastInnerH = 0;

export function ilkkunSkipMapRelayoutForLikelyVirtualKeyboard(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (_ilkkunMapResizeLastInnerW === 0 && _ilkkunMapResizeLastInnerH === 0) {
    _ilkkunMapResizeLastInnerW = w;
    _ilkkunMapResizeLastInnerH = h;
    return false;
  }
  const dw = Math.abs(w - _ilkkunMapResizeLastInnerW);
  const dh = h - _ilkkunMapResizeLastInnerH;
  _ilkkunMapResizeLastInnerW = w;
  _ilkkunMapResizeLastInnerH = h;
  if (dw < 6 && dh < -64) return true;
  return false;
}

/** ???????????????????level) ???????zoom */
function levelToNaverZoom(level: number): number {
  const n = Math.round(21 - Math.max(1, Math.min(14, level)));
  return Math.max(6, Math.min(21, n));
}

function patchMapRelayout(map: any): void {
  if (!map || typeof map.relayout === 'function') return;
  const EV = (window as any).naver?.maps?.Event;
  map.relayout = () => {
    try {
      EV?.trigger?.(map, 'resize');
    } catch {
      /* ignore */
    }
  };
}

let naverReadySingleton: Promise<void> | null = null;

function stripNaverSdkFromPage(): void {
  document.querySelectorAll(NAVER_MAPS_SCRIPT_SEL).forEach((n) => n.remove());
  try {
    delete (window as any).naver;
  } catch {
    (window as any).naver = undefined;
  }
  /** ??? ?????? ???? resolve ????????? ????? ?????????? ???? ??initMapWithRoute ? null */
  naverReadySingleton = null;
}

/** ?? ?? ????????? ???? ?? ??SDK ????????? ?? ??? ??ensureNaverMapsReady ???????*/
export function resetNaverMapsLoader(): void {
  stripNaverSdkFromPage();
}

/** ?????Map ?????? ?????? ?????????????? ???????? ?? ??????????????? ??? */
async function waitForNaverMapsCoreReady(timeoutMs: number): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const n = (window as any).naver?.maps;
      if (n?.Map) {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        const o = getNaverMapsWebServiceOriginHint();
        reject(
          new Error(
            o
              ? `????????SDK???????? ??????? NCP Maps Application ??Web ?????URL??? ${o} ???????? Client ID????API ??? ?????????????`
              : '????????SDK???????? ??????? NCP ????? Web ?????URL?Client ID????API ??? ?????????????',
          ),
        );
        return;
      }
      window.setTimeout(tick, 50);
    };
    tick();
  });
}

/** ?????????geocoder ???????Map ?? ???? ?? ????? ?? ????*/
export async function waitForNaverMapsGeocoder(timeoutMs: number = 24000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const n = (window as any).naver?.maps;
      if (n?.Map && typeof n?.Service?.geocode === 'function') {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        const o = getNaverMapsWebServiceOriginHint();
        reject(
          new Error(
            o
              ? `???????????????? ??????????? ??????? ??? ????????????? ????? NCP ??? Geocoding API???????Web URL(${o})??????????`
              : '???????????????? ??????????? ??????? NCP ?????????????',
          ),
        );
        return;
      }
      window.setTimeout(tick, 80);
    };
    tick();
  });
}

async function waitForNaverMapsReverseGeocoder(timeoutMs: number = 24000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const n = (window as any).naver?.maps;
      if (n?.Map && typeof n?.Service?.reverseGeocode === 'function') {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error('???????????????????????? ????????'));
        return;
      }
      window.setTimeout(tick, 80);
    };
    tick();
  });
}

/** DOM ????? ??? maps.js ??ncpClientId ? ??? ??/???????? ???????????????? ???????? ???????*/
function ncpClientIdFromMapsScriptSrc(src: string | null | undefined): string | null {
  if (!src || !src.trim()) return null;
  try {
    const u = new URL(src, 'https://ilkkun.invalid');
    const id = u.searchParams.get('ncpClientId');
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

async function loadNaverScriptIfNeeded(timeoutMs: number): Promise<void> {
  if (typeof window === 'undefined') return;
  const n = (window as any).naver?.maps;
  if (n?.Map) return;

  const clientId = getNaverNcpClientId();
  if (!clientId) {
    throw new Error(
      '????????Client ID? ??????. PC ?????? ?? .env ??VITE_NAVER_MAP_NCP_CLIENT_ID ????? npm run build ?????????',
    );
  }

  let existing = document.querySelector(NAVER_MAPS_SCRIPT_SEL) as HTMLScriptElement | null;
  if (existing) {
    const prevId = ncpClientIdFromMapsScriptSrc(existing.src);
    if (prevId && prevId !== clientId) {
      stripNaverSdkFromPage();
      existing = null;
    }
  }

  const loadFreshScript = async (cacheBust: boolean) => {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.async = true;
      script.charset = 'utf-8';
      script.src = buildNaverMapsScriptUrl(clientId, cacheBust);
      script.onload = () => resolve();
      script.onerror = () => {
        const origin = getNaverMapsWebServiceOriginHint();
        reject(
          new Error(
            `????????SDK ????? ?? ???(origin=${origin || '-'}, clientId=${maskMapClientId(clientId)})`,
          ),
        );
      };
      document.head.appendChild(script);
    });
  };

  if (!existing) {
    // ?????????? ??, ??? ???? ?? ???????????????????/?? ?? ???)
    try {
      await loadFreshScript(false);
    } catch {
      stripNaverSdkFromPage();
      await new Promise((r) => setTimeout(r, 180));
      await loadFreshScript(true);
    }
    return;
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      if (pollId != null) window.clearInterval(pollId);
      resolve();
    };
    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      if (pollId != null) window.clearInterval(pollId);
      reject(new Error(msg));
    };
    let pollId: number | null = null;

    const tryFinish = () => {
      const nm = (window as any).naver?.maps;
      if (nm?.Map) {
        done();
      }
    };

    existing.addEventListener('load', tryFinish);
    existing.addEventListener('error', () => fail('????????SDK ????????????? ???????'));

    const started = Date.now();
    const pollCap = Math.max(24_000, timeoutMs + 8000);
    pollId = window.setInterval(() => {
      tryFinish();
      if (!settled && Date.now() - started > pollCap) {
        const o = getNaverMapsWebServiceOriginHint();
        const cid = maskMapClientId(clientId);
        fail(
          o
            ? `????????SDK? ???? ???????? NCP Maps Application?Client ID(${cid})?Web ?????URL(???: ${o})??????????`
            : `????????SDK? ???? ???????? NCP Maps Application???????Client ID(${cid})??????????`,
        );
      }
    }, 300);
    tryFinish();
  });
}

export interface MapCoords {
  lat: number;
  lng: number;
}

function haversineMetersQuick(a: MapCoords, b: MapCoords): number {
  const R = 6371000;
  const phi1 = (a.lat * Math.PI) / 180;
  const phi2 = (b.lat * Math.PI) / 180;
  const dPhi = ((b.lat - a.lat) * Math.PI) / 180;
  const dLambda = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}

/** ???? ???? ?? ??(??) ???????????? ??*/
export function straightLineDistanceMeters(a: MapCoords, b: MapCoords): number {
  return haversineMetersQuick(a, b);
}

function bearingDegrees(from: MapCoords, to: MapCoords): number {
  const phi1 = (from.lat * Math.PI) / 180;
  const phi2 = (to.lat * Math.PI) / 180;
  const dLambda = ((to.lng - from.lng) * Math.PI) / 180;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return ((theta * 180) / Math.PI + 360) % 360;
}

export function addMapClickListener(map: any, handler: (lat: number, lng: number) => void): void {
  const naver = (window as any).naver;
  if (!naver?.maps?.Event || !map) return;
  naver.maps.Event.addListener(map, 'click', (e: { coord?: any }) => {
    const c = e?.coord;
    if (!c) return;
    if (typeof c.lat === 'function' && typeof c.lng === 'function') {
      handler(c.lat(), c.lng());
      return;
    }
    if (typeof c.y === 'number' && typeof c.x === 'number') {
      handler(c.y, c.x);
    }
  });
}

let idleMapPreloadScheduled = false;

/** ???? ??? ??? idle???????? ???SDK ???????????? TTI ?? */
export function scheduleNaverMapsPreloadWhenIdle(): void {
  if (typeof window === 'undefined') return;
  if ((window as any).naver?.maps?.Map) return;
  if (idleMapPreloadScheduled) return;
  idleMapPreloadScheduled = true;
  const run = () => {
    void ensureNaverMapsReady().catch(() => {
      idleMapPreloadScheduled = false;
    });
  };
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(run, { timeout: 8000 });
  } else {
    window.setTimeout(run, 3500);
  }
}

export const ensureNaverMapsReady = (timeoutMs: number = 28000): Promise<void> => {
  if (typeof window !== 'undefined' && (window as any).naver?.maps?.Map) {
    return Promise.resolve();
  }
  if (naverReadySingleton) return naverReadySingleton;

  naverReadySingleton = (async () => {
    const once = async () => {
      await loadNaverScriptIfNeeded(timeoutMs);
      await waitForNaverMapsCoreReady(timeoutMs);
    };
    try {
      await once();
    } catch {
      stripNaverSdkFromPage();
      await new Promise((r) => setTimeout(r, 450));
      await once();
    }
  })().catch((err) => {
    naverReadySingleton = null;
    throw err instanceof Error ? err : new Error(String(err));
  });

  return naverReadySingleton;
};

export function waitForMapContainerSize(
  el: HTMLElement,
  options?: {
    minWidth?: number;
    minHeight?: number;
    timeoutMs?: number;
    /** ???flex ???????? 0??? ??? ?????????px ??(?????important) */
    fallbackHeightPx?: number;
    hostElement?: HTMLElement | null;
  },
): Promise<void> {
  const minW = options?.minWidth ?? 10;
  const minH = options?.minHeight ?? 10;
  const timeoutMs = options?.timeoutMs ?? 6000;
  const fallbackPx = options?.fallbackHeightPx;
  const hostEl = options?.hostElement ?? null;

  const applyFallbackHeight = () => {
    if (fallbackPx == null || !Number.isFinite(fallbackPx) || fallbackPx <= 0) return;
    const px = `${fallbackPx}px`;
    try {
      el.style.setProperty('height', px, 'important');
      el.style.setProperty('min-height', px, 'important');
      if (hostEl) {
        hostEl.style.setProperty('min-height', px, 'important');
        hostEl.style.setProperty('height', px, 'important');
      }
      void el.offsetHeight;
    } catch {
      /* ignore */
    }
  };

  const passes = () => {
    const r = el.getBoundingClientRect();
    return r.width >= minW && r.height >= minH;
  };

  if (passes()) return Promise.resolve();

  return new Promise((resolve, reject) => {
    applyFallbackHeight();
    if (passes()) {
      resolve();
      return;
    }

    const deadline = Date.now() + timeoutMs;
    let settled = false;
    let ro: ResizeObserver | null = null;
    let iv: number | null = null;
    let deadlineTimer: number | null = null;

    const cleanup = () => {
      ro?.disconnect();
      if (iv != null) window.clearInterval(iv);
      if (deadlineTimer != null) window.clearTimeout(deadlineTimer);
    };

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const check = () => {
      if (settled) return;
      if (passes()) {
        finish(() => resolve());
        return;
      }
      if (Date.now() >= deadline) {
        applyFallbackHeight();
        if (passes()) {
          finish(() => resolve());
          return;
        }
        const r = el.getBoundingClientRect();
        finish(() =>
          reject(
            new Error(
              `지도 컨테이너 크기를 확인하지 못했습니다 (${Math.round(r.width)}×${Math.round(r.height)}px).`,
            ),
          ),
        );
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => check());
      ro.observe(el);
    } else {
      iv = window.setInterval(() => check(), 400);
    }
    deadlineTimer = window.setTimeout(() => check(), timeoutMs + 16);
  });
}

function parseGeocodePoint(item: any): MapCoords | null {
  const p = item?.point;
  if (p != null && typeof p === 'object') {
    const x = typeof p.x === 'number' ? p.x : parseFloat(String(p.x));
    const y = typeof p.y === 'number' ? p.y : parseFloat(String(p.y));
    if (Number.isFinite(x) && Number.isFinite(y)) return { lat: y, lng: x };
  }
  if (item?.x != null && item?.y != null) {
    const lng = parseFloat(String(item.x));
    const lat = parseFloat(String(item.y));
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

/** ?? ??? result.items ?? NCP v2 addresses[] ????? */
function extractGeocodeItems(response: any): any[] {
  const items = response?.result?.items;
  if (Array.isArray(items) && items.length) return items;
  const v2addr = response?.v2?.addresses;
  if (Array.isArray(v2addr) && v2addr.length) return v2addr;
  const top = response?.addresses;
  if (Array.isArray(top) && top.length) return top;
  return [];
}

function isGeocodeStatusOk(status: unknown, response: any, Status: { OK?: unknown; ERROR?: unknown }): boolean {
  if (status === Status.OK) return true;
  if (status === 200 || status === 'OK') return true;
  const vs = response?.v2?.status;
  if (vs === 'OK' || vs?.name === 'ok' || vs?.code === 0) return true;
  if (status === Status.ERROR) return false;
  return false;
}

export const getCoordsFromAddress = async (address: string): Promise<MapCoords> => {
  const query = stripNonGeocodableTokens(normalizeAddressForGeocode(address));
  if (!query) {
    throw new Error('??? ?? ???????????????? ????? ??????.');
  }

  try {
    const cached = await fetchGeocodeFromServer(query);
    if (cached && Number.isFinite(cached.lat) && Number.isFinite(cached.lng)) {
      return { lat: cached.lat, lng: cached.lng };
    }
  } catch {
    /* ??? ?? ??????????? ????? SDK ??? */
  }

  await waitForNaverMapsGeocoder(24000);

  return new Promise((resolve, reject) => {
    const naver = (window as any).naver;
    if (!naver?.maps?.Service?.geocode) {
      reject(new Error('?????????? ?????????? ??? ?????? ????????'));
      return;
    }

    const tryQueries = buildGeocodeQueryCandidates(query);

    let qi = 0;
    let lastStatus: unknown;
    let lastDetail = '';
    const Status = naver.maps.Service.Status;

    const tryNext = () => {
      if (qi >= tryQueries.length) {
        const st =
          lastStatus === undefined || lastStatus === null
            ? 'UNKNOWN'
            : typeof lastStatus === 'object'
              ? JSON.stringify(lastStatus)
              : String(lastStatus);
        const hint =
          lastDetail ||
          '(????????? ?????????????? NCP ??? Geocoding?Web URL???? ???? ????????)';
        reject(
          new Error(
            `?????????????? ??????? ???????? ???: ${st}. ???????: ${tryQueries.join(' ??')}. ${hint}`,
          ),
        );
        return;
      }
      const q = tryQueries[qi++];
      const finishQuery = (status: unknown, response: any, alreadyTriedQuery: boolean) => {
        lastStatus = status;
        if (!isGeocodeStatusOk(status, response, Status)) {
          tryNext();
          return;
        }
        let items = extractGeocodeItems(response);
        if (!items.length && !alreadyTriedQuery) {
          naver.maps.Service.geocode({ query: q } as any, (s2: unknown, r2: any) =>
            finishQuery(s2, r2, true),
          );
          return;
        }
        if (!items.length) {
          lastDetail = `?? 0??"${q}" ????????????????? ????????`;
          tryNext();
          return;
        }
        const preferredIdx = pickPreferredGeocodeItemIndex(items, q, (it) => !!parseGeocodePoint(it));
        if (preferredIdx >= 0) {
          const coords = parseGeocodePoint(items[preferredIdx]);
          if (coords) {
            resolve(coords);
            return;
          }
        }
        lastDetail = `지번 불일치("${q}")`;
        tryNext();
      };
      naver.maps.Service.geocode({ address: q } as any, (status: unknown, response: any) =>
        finishQuery(status, response, false),
      );
    };
    tryNext();
  });
};

/**
 * ????????? ????????????. ?? ????? ????????????? ????? ??????.
 * (??? ?????????? ?? ????? ???????? UX? ?????????.)
 */
export function getApproximateCoordsWhenGeocodeFails(seedAddress: string): MapCoords {
  const s = normalizeAddressForGeocode(seedAddress) || 'fallback';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  const u1 = h / 0x1_0000_0000;
  const h2 = (Math.imul(h, 1103515245) + 12345) >>> 0;
  const u2 = h2 / 0x1_0000_0000;
  const lat = 37.42 + u1 * 0.28;
  const lng = 126.75 + u2 * 0.55;
  return { lat, lng };
}

export async function getCoordsFromAddressOrFallback(address: string): Promise<{
  coords: MapCoords;
  verified: boolean;
}> {
  const q = normalizeAddressForGeocode(address);
  if (!q) {
    return { coords: getApproximateCoordsWhenGeocodeFails(address || 'empty'), verified: false };
  }
  try {
    const coords = await getCoordsFromAddress(address);
    return { coords, verified: true };
  } catch (e) {
    /**
     * 한국 도로명·지번 주소는 가짜 서울 박스 핀을 찍지 않습니다.
     * (짧은 지번 오탐 시 옆 필지·엉뚱한 핀이 등록·상세에 남는 문제 방지)
     */
    if (
      shouldPreferFreshGeocodeForAddress(q) ||
      /[가-힣0-9]+(?:동|리|가|로|길)/.test(q) ||
      /(시|군|구)/.test(q)
    ) {
      throw e instanceof Error ? e : new Error(String(e || 'geocode failed'));
    }
    return { coords: getApproximateCoordsWhenGeocodeFails(address), verified: false };
  }
}

export const getAddressFromCoords = async (coords: MapCoords): Promise<string> => {
  await waitForNaverMapsReverseGeocoder(24000);
  return new Promise((resolve, reject) => {
    const naver = (window as any).naver;
    if (!naver?.maps?.Service?.reverseGeocode) {
      reject(new Error('??????????????????????? ?????????? ????????'));
      return;
    }
    const Status = naver.maps.Service.Status;
    const loc = new naver.maps.LatLng(coords.lat, coords.lng);
    naver.maps.Service.reverseGeocode({ location: loc }, (status: unknown, response: any) => {
      if (status !== Status.OK) {
        reject(new Error('????? ??????? ???????'));
        return;
      }
      const items: any[] = response?.result?.items || [];
      const road = items.find((i) => i?.isRoadAddress);
      const line = String(road?.address || items[0]?.address || '').trim();
      resolve(line || '?????????????????.');
    });
  });
};

const escHtmlForMapInfo = (s: string) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

type MapBadgeRouteKind = 'departure' | 'destination' | 'neutral';

function resolveMapBadgeKind(
  label: string,
  kind?: 'departure' | 'destination',
): MapBadgeRouteKind {
  if (kind === 'departure') return 'departure';
  if (kind === 'destination') return 'destination';
  const t = String(label || '').replace(/\s/g, '');
  if (/\uCD9C\uBC1C|\uCD9C|\uC2DC\uC791|from/i.test(t)) return 'departure';
  if (/\uB3C4\uCC29|\uB3C4|\uBAA9\uC801|\uCC29|to|\uB3C4\uCC29\uC9C0/i.test(t)) return 'destination';
  return 'neutral';
}

function mapBadgeNeonTheme(kind: MapBadgeRouteKind) {
  switch (kind) {
    case 'departure':
      return {
        border: '#1d4ed8',
        accent: '#3b82f6',
        glow: 'rgba(29,78,216,.22)',
        header: 'linear-gradient(135deg,#312e81 0%,#4338ca 38%,#2563eb 68%,#38bdf8 100%)',
        text: '#0f172a',
        chip: 'DEP',
        chipBg: 'rgba(255,255,255,.92)',
        bodyBg: 'linear-gradient(180deg,#ffffff 0%,#f8fafc 100%)',
      };
    case 'destination':
      return {
        border: '#b45309',
        accent: '#d97706',
        glow: 'rgba(180,83,9,.2)',
        header: 'linear-gradient(135deg,#78350f 0%,#b45309 55%,#d97706 100%)',
        text: '#1c1917',
        chip: 'ARR',
        chipBg: 'rgba(255,255,255,.92)',
        bodyBg: 'linear-gradient(180deg,#fffdf8 0%,#fff7ed 100%)',
      };
    default:
      return {
        border: '#475569',
        accent: '#64748b',
        glow: 'rgba(71,85,105,.18)',
        header: 'linear-gradient(135deg,#334155 0%,#475569 100%)',
        text: '#0f172a',
        chip: 'LOC',
        chipBg: 'rgba(255,255,255,.92)',
        bodyBg: 'linear-gradient(180deg,#ffffff 0%,#f8fafc 100%)',
      };
  }
}

/** 지도 출발지·도착지 뱃지 스타일 — `folderTab` 은 폴더 탭형(구인상세 등) */
export type MapBadgeStyle = 'default' | 'folderTab';

/** InfoWindow — 기본 뱃지 */
export const buildPremiumMapInfoHtml = (badgeLabel: string, bodyText: string): string => {
  const b = escHtmlForMapInfo(badgeLabel);
  const t = escHtmlForMapInfo(bodyText);
  const theme = mapBadgeNeonTheme(resolveMapBadgeKind(badgeLabel));
  return `<div style="min-width:236px;max-width:320px;padding:0;border-radius:14px 18px 18px 18px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif;background:${theme.bodyBg};border:1px solid rgba(255,255,255,.65);box-shadow:0 10px 28px rgba(15,23,42,.16),0 0 0 1px ${theme.border}33,0 0 18px ${theme.glow};">
  <div style="padding:11px 14px 10px;background:${theme.header};border-bottom:1px solid rgba(255,255,255,.22);">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span style="display:inline-flex;align-items:center;justify-content:center;min-width:38px;padding:3px 7px;border-radius:6px;border:1px solid rgba(255,255,255,.35);background:${theme.chipBg};font:900 8px/1 ui-monospace,monospace;letter-spacing:.2em;color:${theme.border};">${theme.chip}</span>
      <span style="flex:1;text-align:right;font-size:10.5px;font-weight:800;letter-spacing:.14em;color:#ffffff;text-shadow:0 1px 2px rgba(0,0,0,.18);">${b}</span>
    </div>
  </div>
  <div style="padding:13px 15px 15px;font-size:12.5px;line-height:1.62;font-weight:600;color:${theme.text};word-break:keep-all;background:${theme.bodyBg};border-top:2px solid ${theme.accent}33;">${t}</div>
</div>`;
};

/** 구인상세 — 프리미엄 기둥형(obelisk) 마커 */
function folderTabFutureTheme(kind: MapBadgeRouteKind): {
  accent: string;
  accentSoft: string;
  rim: string;
  headTop: string;
  headBottom: string;
  pillarTop: string;
  pillarBottom: string;
  label: string;
  sub: string;
  chip: string;
} {
  if (kind === 'destination') {
    return {
      accent: '#fcd34d',
      accentSoft: 'rgba(252,211,77,0.2)',
      rim: '#d97706',
      headTop: 'rgba(30,24,16,0.98)',
      headBottom: 'rgba(10,8,6,0.99)',
      pillarTop: '#92400e',
      pillarBottom: '#fbbf24',
      label: '#fffbeb',
      sub: '#a8a29e',
      chip: 'ARR',
    };
  }
  if (kind === 'departure') {
    return {
      accent: '#67e8f9',
      accentSoft: 'rgba(103,232,249,0.2)',
      rim: '#0284c7',
      headTop: 'rgba(10,18,36,0.98)',
      headBottom: 'rgba(2,6,16,0.99)',
      pillarTop: '#1e3a8a',
      pillarBottom: '#22d3ee',
      label: '#e0f2fe',
      sub: '#94a3b8',
      chip: 'DEP',
    };
  }
  return {
    accent: '#cbd5e1',
    accentSoft: 'rgba(203,213,225,0.16)',
    rim: '#64748b',
    headTop: 'rgba(30,41,59,0.98)',
    headBottom: 'rgba(15,23,42,0.99)',
    pillarTop: '#475569',
    pillarBottom: '#64748b',
    label: '#f8fafc',
    sub: '#94a3b8',
    chip: 'LOC',
  };
}

/** 핀/InfoWindow 크기 */
function folderTabBadgeMetrics(label: string, mode: 'pin' | 'info'): {
  width: number;
  tabY: number;
  bodyBottom: number;
  fontSize: number;
  subFontSize?: number;
  pointerH: number;
  anchorY?: number;
} {
  const chars = Math.max(2, String(label || '').replace(/\s/g, '').length);
  if (mode === 'pin') {
    const fontSize = 10;
    const headH = 26;
    const pointerH = 9;
    const width = Math.round(Math.max(50, Math.min(62, chars * fontSize * 0.84 + 24)));
    return { width, tabY: 0, bodyBottom: headH, fontSize, pointerH, anchorY: headH + pointerH };
  }
  const fontSize = 12;
  const subFontSize = 10.5;
  const bodyBottom = Math.round(22 + fontSize * 2.1 + subFontSize * 1.08 + 6);
  const width = Math.round(Math.max(180, Math.min(228, chars * fontSize * 0.86 + 60)));
  return { width, tabY: 0, bodyBottom, fontSize, subFontSize, pointerH: 0 };
}

function folderTabSvgMarkup(opts: {
  kind: MapBadgeRouteKind;
  theme: ReturnType<typeof mapBadgeNeonTheme>;
  width: number;
  tabY: number;
  bodyBottom: number;
  gradId: string;
  label: string;
  subLabel?: string;
  fontSize: number;
  subFontSize?: number;
  pointerH?: number;
}): string {
  const { kind, width: W, bodyBottom, gradId, label, subLabel, fontSize, subFontSize, pointerH = 0 } = opts;
  const t = folderTabFutureTheme(kind);
  const esc = (v: string) =>
    String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  if (subLabel) {
    const H = bodyBottom;
    const inset = 3;
    const labelY = H * 0.37 + fontSize * 0.32;
    const subY = H * 0.71 + (subFontSize ?? 10) * 0.28;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
  <defs>
    <linearGradient id="${gradId}-head" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${t.headTop}"/>
      <stop offset="100%" stop-color="${t.headBottom}"/>
    </linearGradient>
  </defs>
  <rect x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" rx="12" fill="url(#${gradId}-head)" stroke="${t.rim}" stroke-width="1.2"/>
  <rect x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" rx="12" fill="none" stroke="${t.accent}" stroke-width="0.55" opacity="0.55"/>
  <line x1="${inset + 10}" y1="${inset + 9}" x2="${W - inset - 10}" y2="${inset + 9}" stroke="${t.accent}" stroke-width="0.65" opacity="0.45"/>
  <rect x="${W - inset - 28}" y="${inset + 5}" width="22" height="11" rx="3" fill="rgba(255,255,255,0.05)" stroke="${t.accent}" stroke-width="0.65"/>
  <text x="${W - inset - 17}" y="${inset + 12.5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="6.5" font-weight="700" letter-spacing="0.12em" fill="${t.accent}">${t.chip}</text>
  <text x="${W / 2}" y="${labelY}" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="0.08em" fill="${t.label}">${esc(label)}</text>
  <text x="${W / 2}" y="${subY}" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif" font-size="${subFontSize ?? 10.5}" font-weight="500" fill="${t.sub}">${esc(subLabel)}</text>
</svg>`;
  }

  const cx = W / 2;
  const headH = bodyBottom;
  const totalH = headH + pointerH;
  const headInset = 1.5;
  const headR = 7;
  const neckW = 22;
  const pillarW = 11.2;
  const shaftH = 4.2;
  const footRy = 3.1;
  const labelY = headH * 0.56 + fontSize * 0.3;
  const pillarTop = headH - 0.8;
  const shaftBottom = pillarTop + shaftH;
  const footCy = totalH - footRy;
  const anchorTipY = totalH;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}" viewBox="0 0 ${W} ${totalH}" role="img" aria-label="${esc(label)}">
  <defs>
    <linearGradient id="${gradId}-head" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${t.headTop}"/>
      <stop offset="100%" stop-color="${t.headBottom}"/>
    </linearGradient>
    <linearGradient id="${gradId}-pillar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.pillarTop}"/>
      <stop offset="50%" stop-color="${t.pillarBottom}"/>
      <stop offset="100%" stop-color="${t.pillarTop}"/>
    </linearGradient>
    <linearGradient id="${gradId}-shine" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.2)"/>
      <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
  </defs>
  <ellipse cx="${cx}" cy="${anchorTipY - 0.2}" rx="${pillarW * 0.62}" ry="1.35" fill="${t.accentSoft}"/>
  <path d="M ${cx - pillarW / 2} ${pillarTop} L ${cx - pillarW / 2} ${shaftBottom} Q ${cx - pillarW / 2} ${footCy + footRy * 0.15} ${cx} ${footCy + footRy} Q ${cx + pillarW / 2} ${footCy + footRy * 0.15} ${cx + pillarW / 2} ${shaftBottom} Z" fill="url(#${gradId}-pillar)" stroke="${t.accent}" stroke-width="0.95"/>
  <ellipse cx="${cx}" cy="${footCy}" rx="${pillarW / 2 + 0.35}" ry="${footRy}" fill="url(#${gradId}-pillar)" stroke="${t.accent}" stroke-width="0.75"/>
  <line x1="${cx - pillarW / 2 + 2.2}" y1="${pillarTop + 0.8}" x2="${cx - pillarW / 2 + 2.2}" y2="${shaftBottom - 0.2}" stroke="rgba(255,255,255,0.3)" stroke-width="0.75"/>
  <line x1="${cx + pillarW / 2 - 2.2}" y1="${pillarTop + 0.8}" x2="${cx + pillarW / 2 - 2.2}" y2="${shaftBottom - 0.2}" stroke="rgba(0,0,0,0.24)" stroke-width="0.6"/>
  <circle cx="${cx}" cy="${anchorTipY}" r="1.35" fill="${t.accent}" opacity="0.95"/>
  <path d="M ${cx - neckW / 2} ${headH - 2.2} L ${cx + neckW / 2} ${headH - 2.2} L ${cx + pillarW / 2 + 0.4} ${pillarTop + 0.6} L ${cx - pillarW / 2 - 0.4} ${pillarTop + 0.6} Z" fill="${t.headBottom}" stroke="${t.rim}" stroke-width="0.55"/>
  <rect x="${headInset}" y="${headInset}" width="${W - headInset * 2}" height="${headH - headInset * 2 - 1.2}" rx="${headR}" fill="url(#${gradId}-head)" stroke="${t.rim}" stroke-width="1.1"/>
  <rect x="${headInset + 0.5}" y="${headInset + 0.5}" width="${W - (headInset + 0.5) * 2}" height="${headH - (headInset + 0.5) * 2 - 1.2}" rx="${headR - 0.5}" fill="none" stroke="${t.accent}" stroke-width="0.5" opacity="0.78"/>
  <path d="M ${headInset + 3} ${headInset + 5} H ${headInset + 9} V ${headInset + 3} M ${W - headInset - 9} ${headH - headInset - 3} H ${W - headInset - 3} V ${headH - headInset - 5}" fill="none" stroke="${t.accent}" stroke-width="0.85" stroke-linecap="round" opacity="0.58"/>
  <rect x="${headInset + 2}" y="${headInset + 2}" width="${W - (headInset + 2) * 2}" height="${headH * 0.32}" rx="${headR - 1}" fill="url(#${gradId}-shine)" opacity="0.42"/>
  <line x1="${headInset + 7}" y1="${headInset + 6}" x2="${W - headInset - 7}" y2="${headInset + 6}" stroke="${t.accent}" stroke-width="0.5" opacity="0.5"/>
  <line x1="${headInset + 9}" y1="${labelY + 2.5}" x2="${W - headInset - 9}" y2="${labelY + 2.5}" stroke="${t.accent}" stroke-width="0.4" opacity="0.28"/>
  <text x="${cx}" y="${labelY}" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="0.07em" fill="${t.label}">${esc(label)}</text>
</svg>`;
}

/** InfoWindow — 출발/도착 마커와 동일 translucentWhite 스타일 */
export const buildFolderTabMapInfoHtml = (badgeLabel: string, bodyText: string): string => {
  const kind = resolveMapBadgeKind(badgeLabel);
  const balloonKind =
    kind === 'departure' ? 'departure' : kind === 'destination' ? 'destination' : 'departure';
  return buildRouteEndpointInfoHtml(badgeLabel, bodyText, balloonKind);
};

function resolveRouteEndpointAccentHex(
  accent?: 'personal' | 'corporate' | string,
): string | undefined {
  if (typeof accent === 'string' && accent.startsWith('#')) return accent;
  if (accent === 'corporate') return '#f59e0b';
  if (accent === 'personal') return '#22d3ee';
  return undefined;
}

function mapInfoHtmlForStyle(
  badgeLabel: string,
  bodyText: string,
  badgeStyle?: MapBadgeStyle,
  accent?: 'personal' | 'corporate' | string,
): string {
  const kind = resolveMapBadgeKind(badgeLabel);
  if (kind === 'departure' || kind === 'destination') {
    return buildRouteEndpointInfoHtml(
      badgeLabel,
      bodyText,
      kind,
      resolveRouteEndpointAccentHex(accent),
    );
  }
  if (badgeStyle === 'folderTab') return buildFolderTabMapInfoHtml(badgeLabel, bodyText);
  return buildPremiumMapInfoHtml(badgeLabel, bodyText);
}

const buildPremiumMapLoadingHtml = (): string =>
  `<div style="min-width:212px;padding:14px 16px;border-radius:6px 14px 14px 14px;background:linear-gradient(148deg,rgba(6,10,20,.97),rgba(14,22,38,.96));border:1px solid rgba(34,211,238,.42);box-shadow:0 0 22px rgba(34,211,238,.35),0 14px 36px rgba(0,0,0,.5);color:#67e8f9;font:600 12px/1.4 ui-monospace,monospace;">SYNC??/div>`;

const buildPremiumMapErrorHtml = (msg: string): string =>
  `<div style="min-width:212px;padding:14px 16px;border-radius:6px 14px 14px 14px;background:linear-gradient(148deg,rgba(24,10,14,.97),rgba(38,16,20,.95));border:1px solid rgba(248,113,113,.48);box-shadow:0 0 18px rgba(248,113,113,.28),0 14px 36px rgba(0,0,0,.5);color:#fecaca;font-size:12px;">${escHtmlForMapInfo(msg)}</div>`;

export type MapMarkerHandle = {
  map: any;
  marker: any;
  dispose?: () => void;
  relocateDestination?: (coords: MapCoords, destAddressLine: string) => void;
};

export const initMapWithMarker = (
  container: HTMLElement,
  coords: MapCoords,
  level: number = 3,
): MapMarkerHandle | null => {
  const naver = (window as any).naver;
  if (!naver?.maps) return null;

  clearMapContainer(container);

  const center = new naver.maps.LatLng(coords.lat, coords.lng);
  const map = new naver.maps.Map(container, {
    center,
    zoom: levelToNaverZoom(level),
    draggable: true,
    zoomControl: true,
  });
  patchMapRelayout(map);
  attachNaverMapRelayoutGestureGuard(map);

  const marker = new naver.maps.Marker({
    position: center,
    map,
  });

  scheduleMapRelayout(map);

  return { map, marker };
};

/** ????(m) ?? ??setCenter, ?????panTo ??????????? */
const MAP_PAN_TO_MAX_JUMP_M = 3200;

export const mapPanOrSetCenter = (
  map: {
    panTo?: (ll: unknown) => void;
    setCenter?: (ll: unknown) => void;
    getCenter?: () => { lat: () => number; lng: () => number };
  } | null | undefined,
  ll: unknown,
): void => {
  if (!map || !ll) return;
  try {
    const hasPan = typeof map.panTo === 'function';
    const hasSet = typeof map.setCenter === 'function';
    if (!hasPan && hasSet) {
      map.setCenter!(ll);
      return;
    }
    if (!hasPan) return;

    let jumpM = 0;
    try {
      const c = typeof map.getCenter === 'function' ? map.getCenter() : null;
      const dest = ll as { lat?: () => number; lng?: () => number };
      if (c && dest && typeof dest.lat === 'function' && typeof dest.lng === 'function') {
        jumpM = haversineMetersQuick(
          { lat: c.lat(), lng: c.lng() },
          { lat: dest.lat(), lng: dest.lng() },
        );
      }
    } catch {
      jumpM = 0;
    }

    if (hasSet && jumpM > MAP_PAN_TO_MAX_JUMP_M) {
      map.setCenter!(ll);
    } else {
      map.panTo!(ll);
    }
  } catch {
    /* ignore */
  }
};

export const relocateSingleMarkerMap = (handle: MapMarkerHandle, coords: MapCoords): void => {
  const naver = (window as any).naver;
  if (!naver?.maps || !handle?.map || !handle?.marker) return;
  const ll = new naver.maps.LatLng(coords.lat, coords.lng);
  try {
    handle.marker.setPosition(ll);
    mapPanOrSetCenter(handle.map, ll);
    scheduleMapRelayout(handle.map);
  } catch {
    /* ignore */
  }
};

const MAP_MARKER_STAR_URL = 'https://t1.daumcdn.net/localimg/localimages/07/mapapidoc/markerStar.png';
const MAP_MARKER_RED_URL = 'https://t1.daumcdn.net/localimg/localimages/07/mapapidoc/marker_red.png';

export type RoutePinLabels = {
  originAddress: string;
  destinationAddress: string;
  /** false????? GPS ?? ???????? ?? */
  enableUserGps?: boolean;
  /**
   * AI FGS 캐시 등 — WebView GPS 없이 한 번 꽂는 내 위치 핀(발열↓).
   * enableUserGps 와 동시면 watch 가 우선.
   */
  staticUserCoords?: { lat: number; lng: number } | null;
  /** GPS ????? ??true, ??????? ??false */
  onUserGpsActiveChange?: (active: boolean) => void;
  /** ??????????? ?? ???????????? ??? ??????/????????????? */
  registrantAccent?: 'personal' | 'corporate';
  /** 출발지·도착지 마커/InfoWindow 뱃지 스타일 */
  badgeStyle?: MapBadgeStyle;
  /** 서버 선계산 도로망 (TMAP/OSRM). 클라이언트가 길찾기를 호출하지 않음 */
  uiRouteCoordinates?: Array<{ lat: number; lng: number } | [number, number]>;
  /**
   * navi — 심부름만. TMAP 도로망 + 직선 보조선.
   * straight(기본) — 다른 메뉴. 출발지·도착지 직선만.
   */
  routeDrawMode?: 'straight' | 'navi';
};

function escapeHtmlAttr(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SVG_NS = 'http://www.w3.org/2000/svg';

type GpsSvgOverlayVariant = 'routeSky' | 'corporate';

function buildGoldGpsSvgOverlay(variant: GpsSvgOverlayVariant = 'routeSky'): {
  root: HTMLElement;
  setHeading: (deg: number) => void;
} {
  const cx = 18;
  const cy = 18;
  const root = document.createElement('div');
  root.style.cssText =
    'width:36px;height:36px;pointer-events:none;display:block;flex-shrink:0;filter:drop-shadow(0 2px 4px rgba(0,0,0,.55));';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '36');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.style.cssText = 'display:block;overflow:visible;';

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('transform', `rotate(0 ${cx} ${cy})`);

  const halo = document.createElementNS(SVG_NS, 'circle');
  halo.setAttribute('cx', String(cx));
  halo.setAttribute('cy', String(cy));
  halo.setAttribute('r', '13');
  if (variant === 'corporate') {
    halo.setAttribute('fill', 'rgba(167,139,250,0.45)');
    halo.setAttribute('stroke', '#ede9fe');
    halo.setAttribute('stroke-width', '2.5');
  } else {
    halo.setAttribute('fill', 'rgba(34,211,238,0.45)');
    halo.setAttribute('stroke', '#ecfeff');
    halo.setAttribute('stroke-width', '2.5');
  }

  const arrow = document.createElementNS(SVG_NS, 'path');
  arrow.setAttribute('d', `M ${cx} 5 L ${cx + 7.5} 23 L ${cx} 18 L ${cx - 7.5} 23 Z`);
  if (variant === 'corporate') {
    arrow.setAttribute('fill', '#a78bfa');
    arrow.setAttribute('stroke', '#4c1d95');
    arrow.setAttribute('stroke-width', '1.5');
  } else {
    arrow.setAttribute('fill', '#22d3ee');
    arrow.setAttribute('stroke', '#0c4a6e');
    arrow.setAttribute('stroke-width', '1.5');
  }
  arrow.setAttribute('stroke-linejoin', 'round');

  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', String(cx));
  dot.setAttribute('cy', String(cy));
  dot.setAttribute('r', '4.5');
  dot.setAttribute('fill', '#ffffff');
  if (variant === 'corporate') {
    dot.setAttribute('stroke', '#7c3aed');
    dot.setAttribute('stroke-width', '2');
  } else {
    dot.setAttribute('stroke', '#0891b2');
    dot.setAttribute('stroke-width', '2');
  }

  g.appendChild(halo);
  g.appendChild(arrow);
  g.appendChild(dot);
  svg.appendChild(g);
  root.appendChild(svg);

  let lastApplied = -9999;
  const setHeading = (deg: number) => {
    const d = Number.isFinite(deg) ? ((deg % 360) + 360) % 360 : 0;
    let delta = Math.abs(d - lastApplied);
    if (delta > 180) delta = 360 - delta;
    if (delta < 15 && lastApplied !== -9999) return;
    lastApplied = d;
    g.setAttribute('transform', `rotate(${d} ${cx} ${cy})`);
  };

  return { root, setHeading };
}

type UserGpsWatchOptions = {
  accent?: 'personal' | 'corporate';
  zIndex?: number;
  onActiveChange?: (active: boolean) => void;
  /** ???????? ?? ????????? ??????? (`initMapWithRoute` ?? */
  onPosition?: (pos: MapCoords) => void;
  /** 도착·출발 핀과 함께 내 위치가 보이도록 첫 GPS 수신 시 fitBounds */
  anchorCoords?: MapCoords;
};

function fitMapBoundsToAnchorAndUser(
  map: unknown,
  maps: any,
  anchor: MapCoords,
  user: MapCoords,
): void {
  try {
    const bounds = new maps.LatLngBounds();
    bounds.extend(new maps.LatLng(anchor.lat, anchor.lng));
    bounds.extend(new maps.LatLng(user.lat, user.lng));
    (map as { fitBounds?: (b: unknown, pad?: unknown) => void }).fitBounds?.(bounds, {
      top: 56,
      right: 24,
      bottom: 40,
      left: 24,
    });
  } catch {
    try {
      const bounds = new maps.LatLngBounds();
      bounds.extend(new maps.LatLng(anchor.lat, anchor.lng));
      bounds.extend(new maps.LatLng(user.lat, user.lng));
      (map as { fitBounds?: (b: unknown) => void }).fitBounds?.(bounds);
    } catch {
      /* ignore */
    }
  }
}

/** 지도 사용자 GPS — 연속 watchPosition 금지, 희소 getCurrentPosition 만 */
function startNaverMapUserGpsWatch(
  map: unknown,
  maps: any,
  opts: UserGpsWatchOptions = {},
): () => void {
  let mkUser: any = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastGpsPush = 0;
  let activeNotified = false;
  let disposed = false;
  let didFitAnchor = false;
  let inFlight = false;
  const gpsPushMinMs = safeCapacitorIsNativeAppShell() ? 20_000 : 20_000;
  /** 상세 지도 내위치 — 최소 60s (고주파 getCurrentPosition 발열 차단) */
  const sampleIntervalMs = Math.max(60_000, getMobileErrandAiGpsMinMs());
  const zIndex = opts.zIndex ?? 210;
  const gpsVariant: GpsSvgOverlayVariant =
    opts.accent === 'corporate' ? 'corporate' : 'routeSky';

  const handleCoords = (coords: MapCoords) => {
    if (disposed) return;
    const now = Date.now();
    if (now - lastGpsPush < gpsPushMinMs) return;
    lastGpsPush = now;
    const ll = new maps.LatLng(coords.lat, coords.lng);

    if (opts.onPosition) {
      try {
        opts.onPosition(coords);
      } catch {
        /* ignore */
      }
      if (!activeNotified) {
        activeNotified = true;
        try {
          opts.onActiveChange?.(true);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    try {
      if (!mkUser) {
        const { root } = buildGoldGpsSvgOverlay(gpsVariant);
        mkUser = new maps.Marker({
          position: ll,
          map,
          clickable: false,
          zIndex,
          icon: {
            content: root,
            anchor: new maps.Point(18, 18),
          },
        });
        activeNotified = true;
        try {
          opts.onActiveChange?.(true);
        } catch {
          /* ignore */
        }
      } else {
        mkUser.setPosition(ll);
      }
      if (
        !didFitAnchor &&
        opts.anchorCoords &&
        Number.isFinite(opts.anchorCoords.lat) &&
        Number.isFinite(opts.anchorCoords.lng)
      ) {
        didFitAnchor = true;
        fitMapBoundsToAnchorAndUser(map, maps, opts.anchorCoords, coords);
      }
    } catch {
      /* ignore */
    }
  };

  const onGpsError = () => {
    if (disposed) return;
    try {
      opts.onActiveChange?.(false);
    } catch {
      /* ignore */
    }
  };

  const readGpsOnce = async (): Promise<MapCoords | null> => {
    if (disposed) return null;
    if (safeCapacitorIsNativeAppShell()) {
      try {
        const mod: any = await import('@capacitor/geolocation');
        if (disposed) return null;
        const Geolocation = mod?.Geolocation;
        if (Geolocation?.getCurrentPosition) {
          const pos = await Geolocation.getCurrentPosition({
            enableHighAccuracy: false,
            timeout: 15_000,
            maximumAge: getMobileErrandAiGpsMinMs(),
          });
          if (disposed) return null;
          const lat = Number(pos?.coords?.latitude);
          const lng = Number(pos?.coords?.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
        }
      } catch {
        /* fall through */
      }
    }
    if (disposed) return null;
    if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (disposed) {
            resolve(null);
            return;
          }
          const lat = Number(pos.coords.latitude);
          const lng = Number(pos.coords.longitude);
          resolve(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
        },
        () => resolve(null),
        {
          enableHighAccuracy: false,
          maximumAge: getMobileErrandAiGpsMinMs(),
          timeout: 15_000,
        },
      );
    });
  };

  const sample = async () => {
    if (disposed || inFlight) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    inFlight = true;
    try {
      const coords = await readGpsOnce();
      if (disposed) return;
      if (coords) handleCoords(coords);
      else onGpsError();
    } finally {
      inFlight = false;
    }
  };

  const scheduleNext = () => {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    timer = setTimeout(() => {
      timer = null;
      if (disposed) return;
      void sample().finally(() => {
        if (!disposed) scheduleNext();
      });
    }, sampleIntervalMs);
  };

  const onVisGps = () => {
    if (disposed) return;
    if (document.visibilityState === 'visible') {
      void sample().finally(() => {
        if (!disposed) scheduleNext();
      });
    } else if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisGps);
  }

  void sample().finally(() => {
    if (!disposed) scheduleNext();
  });

  return () => {
    disposed = true;
    inFlight = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisGps);
    }
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    try {
      mkUser?.setMap?.(null);
    } catch {
      /* ignore */
    }
    mkUser = null;
    try {
      opts.onActiveChange?.(false);
    } catch {
      /* ignore */
    }
  };
}

function routeMarkerInfoHtml(
  label: string,
  address: string,
  badgeStyle?: MapBadgeStyle,
  accent?: 'personal' | 'corporate' | string,
): string {
  return mapInfoHtmlForStyle(label, address, badgeStyle, accent);
}

type RouteInfoToggleState = {
  openKey: string | null;
};

/** ?????? ??? ??1????? ?? ???, ??? ??? ??????????. ??????????????. */
function bindRouteEndpointInfoToggle(
  EV: { addListener: (target: unknown, event: string, handler: () => void) => unknown },
  map: unknown,
  infoWin: {
    setContent: (html: string) => void;
    open: (m: unknown, marker: unknown) => void;
    close: () => void;
  },
  marker: unknown,
  key: string,
  label: string,
  addr: string,
  state: RouteInfoToggleState,
  badgeStyle?: MapBadgeStyle,
  accent?: 'personal' | 'corporate' | string,
): unknown {
  return EV.addListener(marker, 'click', () => {
    if (state.openKey === key) {
      try {
        infoWin.close();
      } catch {
        /* ignore */
      }
      state.openKey = null;
      return;
    }
    infoWin.setContent(routeMarkerInfoHtml(label, addr, badgeStyle, accent));
    infoWin.open(map, marker);
    state.openKey = key;
  });
}

export type JobLocationEndpointMapOptions = {
  destinationGeocode: string;
  destinationDisplay: string;
  /** profile.geo 등 저장 좌표 — 있으면 geocode 대신 사용 */
  destinationCoords?: MapCoords;
  originGeocode?: string;
  originDisplay?: string;
  originCoords?: MapCoords;
  hideRouteLine?: boolean;
  destinationInfoLabel?: string;
  badgeStyle?: MapBadgeStyle;
  /** 서버 TMAP 도로망 — 있으면 직선 보조선과 함께 그린다 */
  uiRouteCoordinates?: Array<{ lat: number; lng: number } | [number, number]>;
  /** navi 는 심부름만. 기본 straight = 출발·도착 직선 */
  routeDrawMode?: 'straight' | 'navi';
};

function normalizeRouteEndpointKey(raw: string): string {
  return normalizeAddressForGeocode(String(raw || '').trim());
}

function shouldDrawTwoPointRoute(opts: JobLocationEndpointMapOptions): boolean {
  if (opts.hideRouteLine) return false;
  const hasOriginCoord =
    opts.originCoords &&
    Number.isFinite(opts.originCoords.lat) &&
    Number.isFinite(opts.originCoords.lng);
  const hasDestCoord =
    opts.destinationCoords &&
    Number.isFinite(opts.destinationCoords.lat) &&
    Number.isFinite(opts.destinationCoords.lng);
  if (hasOriginCoord && hasDestCoord) {
    const o = opts.originCoords!;
    const d = opts.destinationCoords!;
    if (Math.abs(o.lat - d.lat) > 1e-6 || Math.abs(o.lng - d.lng) > 1e-6) return true;
  }
  const origin = String(opts.originGeocode || opts.originDisplay || '').trim();
  const dest = String(opts.destinationGeocode || opts.destinationDisplay || '').trim();
  if (!origin || !dest || origin === '\uBBF8\uC815' || dest === '\uBBF8\uC815') return false;
  return normalizeRouteEndpointKey(origin) !== normalizeRouteEndpointKey(dest);
}

/** ??? ?? ????/??? ??? + ??? ??????? ??? ?? */
export function initSingleRouteEndpointMap(
  container: HTMLElement,
  coords: MapCoords,
  addressLine: string,
  kind: 'departure' | 'destination' = 'destination',
  infoLabel?: string,
  badgeStyle?: MapBadgeStyle,
): MapMarkerHandle | null {
  const naver = (window as any).naver;
  if (!naver?.maps) return null;
  const maps = naver.maps;
  const EV = maps.Event;

  clearMapContainer(container);

  const ll = new maps.LatLng(coords.lat, coords.lng);
  const map = new maps.Map(container, {
    center: ll,
    zoom: levelToNaverZoom(3),
    draggable: true,
    pinchZoom: true,
    scrollWheel: false,
    zoomControl: true,
  });
  patchMapRelayout(map);
  attachNaverMapRelayoutGestureGuard(map);
  scheduleMapRelayout(map);

  const badgeLabel = infoLabel || (kind === 'departure' ? '출발지' : '도착지');
  let currentLine = String(addressLine || '').trim() || badgeLabel;
  const labeled = buildRouteEndpointBadgeIcon(maps, {
    kind,
    label: badgeLabel,
    pointerEvents: 'auto',
    badgeStyle,
  });
  const marker = new maps.Marker({
    position: ll,
    map,
    clickable: true,
    zIndex: 120,
    icon: {
      content: labeled.content,
      anchor: labeled.anchor,
    },
  });

  const info = new maps.InfoWindow({
    content: mapInfoHtmlForStyle(badgeLabel, currentLine, badgeStyle),
    borderWidth: 0,
    anchorSize: new maps.Size(20, 20),
    anchorSkew: true,
    backgroundColor: 'transparent',
    pixelOffset: new maps.Point(0, -8),
  });
  let infoOpen = false;
  let disposed = false;
  const listeners: unknown[] = [];

  const closeInfo = () => {
    info.close();
    infoOpen = false;
  };

  listeners.push(
    EV.addListener(marker, 'click', () => {
      if (infoOpen) {
        closeInfo();
      } else {
        info.setContent(mapInfoHtmlForStyle(badgeLabel, currentLine, badgeStyle));
        info.open(map, marker);
        infoOpen = true;
      }
    }),
  );

  const stopGpsWatch = startNaverMapUserGpsWatch(map, maps, { zIndex: 210, anchorCoords: coords });

  const relocateDestination = (nextCoords: MapCoords, nextLine: string) => {
    if (disposed) return;
    currentLine = String(nextLine || '').trim() || badgeLabel;
    const nextLl = new maps.LatLng(nextCoords.lat, nextCoords.lng);
    try {
      closeInfo();
      marker.setPosition(nextLl);
      mapPanOrSetCenter(map, nextLl);
      info.setContent(mapInfoHtmlForStyle(badgeLabel, currentLine, badgeStyle));
    } catch {
      /* ignore */
    }
  };

  const dispose = () => {
    disposed = true;
    stopGpsWatch();
    closeInfo();
    for (const l of listeners) {
      try {
        EV.removeListener(l);
      } catch {
        /* ignore */
      }
    }
    try {
      marker.setMap(null);
    } catch {
      /* ignore */
    }
    try {
      map.destroy?.();
    } catch {
      /* ignore */
    }
  };

  return { map, marker, dispose, relocateDestination };
}

/** ????JobLocationMap SSOT ????? ??? ??? ?????? ?? + ??????? */
export async function initJobLocationEndpointMap(
  container: HTMLElement,
  opts: JobLocationEndpointMapOptions,
): Promise<{ handle: MapMarkerHandle | StraightLineTwoPointHandle | null; verified: boolean }> {
  const destGeocode = String(opts.destinationGeocode || '').trim();
  const destDisplay = String(opts.destinationDisplay || destGeocode).trim();
  let destCoords: MapCoords;
  let verified: boolean;
  if (
    opts.destinationCoords &&
    Number.isFinite(opts.destinationCoords.lat) &&
    Number.isFinite(opts.destinationCoords.lng)
  ) {
    destCoords = opts.destinationCoords;
    verified = true;
  } else {
    const resolved = await getCoordsFromAddressOrFallback(destGeocode);
    destCoords = resolved.coords;
    verified = resolved.verified;
  }

  if (shouldDrawTwoPointRoute(opts)) {
    const originGeocode = String(opts.originGeocode || opts.originDisplay || '').trim();
    const originDisplay = String(opts.originDisplay || originGeocode).trim();
    let fromCoords: MapCoords;
    if (
      opts.originCoords &&
      Number.isFinite(opts.originCoords.lat) &&
      Number.isFinite(opts.originCoords.lng)
    ) {
      fromCoords = opts.originCoords;
    } else {
      fromCoords = (await getCoordsFromAddressOrFallback(originGeocode)).coords;
    }
    const two = initStraightLineTwoPointMap(container, fromCoords, destCoords, {
      originAddress: originDisplay,
      destinationAddress: destDisplay,
      enableUserGps: false,
      badgeStyle: opts.badgeStyle,
      routeDrawMode: opts.routeDrawMode === 'navi' ? 'navi' : 'straight',
      uiRouteCoordinates:
        opts.routeDrawMode === 'navi'
          ? parseUiRouteCoordinates(opts.uiRouteCoordinates)
          : undefined,
    });
    return { handle: two, verified };
  }

  const infoLabel = String(opts.destinationInfoLabel || '도착지').trim();
  const singlePinKind: 'departure' | 'destination' =
    resolveMapBadgeKind(infoLabel) === 'departure' ? 'departure' : 'destination';

  if (singlePinKind === 'departure') {
    const originGeocode = String(opts.originGeocode || opts.originDisplay || '').trim();
    const originDisplay = String(
      opts.originDisplay || originGeocode || destDisplay || infoLabel,
    ).trim();
    let originCoordsResolved: MapCoords;
    let originVerified: boolean;
    if (
      opts.originCoords &&
      Number.isFinite(opts.originCoords.lat) &&
      Number.isFinite(opts.originCoords.lng)
    ) {
      originCoordsResolved = opts.originCoords;
      originVerified = true;
    } else if (
      opts.destinationCoords &&
      Number.isFinite(opts.destinationCoords.lat) &&
      Number.isFinite(opts.destinationCoords.lng)
    ) {
      originCoordsResolved = opts.destinationCoords;
      originVerified = true;
    } else if (originGeocode) {
      const resolved = await getCoordsFromAddressOrFallback(originGeocode);
      originCoordsResolved = resolved.coords;
      originVerified = resolved.verified;
    } else {
      originCoordsResolved = destCoords;
      originVerified = verified;
    }
    const single = initSingleRouteEndpointMap(
      container,
      originCoordsResolved,
      originDisplay,
      'departure',
      infoLabel || '출발지',
      opts.badgeStyle,
    );
    return { handle: single, verified: originVerified };
  }

  const single = initSingleRouteEndpointMap(
    container,
    destCoords,
    destDisplay,
    'destination',
    infoLabel || '도착지',
    opts.badgeStyle,
  );
  return { handle: single, verified };
}

function centerFromLatLngBounds(bounds: any): { lat: number; lng: number } {
  try {
    if (bounds?.isEmpty && bounds.isEmpty()) {
      throw new Error('???? ???????????? ??????.');
    }
    const sw = bounds.getSW();
    const ne = bounds.getNE();
    return { lat: (sw.lat() + ne.lat()) / 2, lng: (sw.lng() + ne.lng()) / 2 };
  } catch {
    return { lat: NaN, lng: NaN };
  }
}

/** ??????????????????? ??????? ??/??? ??? */
function createMapLabelBadgeElement(text: string): HTMLElement {
  const kind = resolveMapBadgeKind(text);
  const theme = mapBadgeNeonTheme(kind);
  const el = document.createElement('div');
  el.style.cssText = [
    'position:relative',
    'isolation:isolate',
    'padding:4px 12px 4px 10px',
    'border-radius:999px',
    'font:800 9px/1.25 ui-monospace,system-ui,sans-serif',
    'letter-spacing:.1em',
    `color:${theme.text}`,
    `background:${theme.bodyBg}`,
    `border:1.5px solid ${theme.border}`,
    `box-shadow:0 6px 16px rgba(15,23,42,.14),0 0 0 1px ${theme.border}22`,
    'white-space:nowrap',
    'max-width:118px',
    'overflow:hidden',
    'text-overflow:ellipsis',
  ].join(';');
  el.textContent = text;
  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  dot.style.cssText = `position:absolute;left:5px;top:50%;transform:translateY(-50%);width:5px;height:5px;border-radius:999px;background:${theme.accent};box-shadow:0 0 6px ${theme.glow};`;
  el.prepend(dot);
  el.style.paddingLeft = '14px';
  return el;
}

function naverLabelMarker(
  map: any,
  maps: any,
  latLng: any,
  text: string,
  pixelOffsetY = -42,
  clickable = false,
): any {
  const el = createMapLabelBadgeElement(text);
  return new maps.Marker({
    position: latLng,
    map,
    clickable,
    icon: {
      content: el,
      anchor: new maps.Point(50, pixelOffsetY),
    },
    zIndex: 200,
  });
}

export type StraightLineTwoPointHandle = {
  map: unknown;
  dispose: () => void;
};

function buildFuturisticPinShell(
  sub: string,
  label: string,
  theme: ReturnType<typeof mapBadgeNeonTheme>,
  pointerEvents: 'auto' | 'none',
): { wrap: HTMLDivElement; WRAP_W: number; TAIL_H: number; BOX_H: number } {
  const WRAP_W = 74;
  const TAIL_H = 10;
  const BOX_H = 38;

  const wrap = document.createElement('div');
  wrap.style.cssText = `width:${WRAP_W}px;margin:0;padding:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;pointer-events:${pointerEvents};filter:drop-shadow(0 8px 18px rgba(15,23,42,.18));isolation:isolate;`;

  const box = document.createElement('div');
  if (pointerEvents === 'auto') box.setAttribute('role', 'button');
  box.title = sub;
  box.style.cssText = [
    'box-sizing:border-box',
    'width:100%',
    `min-height:${BOX_H}px`,
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'padding:6px 9px 7px',
    'border-radius:12px 16px 16px 16px',
    'font-family:ui-monospace,system-ui,sans-serif',
    `background:${theme.bodyBg}`,
    `border:1.5px solid ${theme.border}`,
    `box-shadow:0 0 0 1px ${theme.border}22,0 4px 14px ${theme.glow}`,
    'position:relative',
    'overflow:hidden',
    'isolation:isolate',
  ].join(';');

  const ribbon = document.createElement('div');
  ribbon.setAttribute('aria-hidden', 'true');
  ribbon.style.cssText = `position:absolute;top:0;left:0;right:0;height:3px;background:${theme.header};`;
  box.appendChild(ribbon);

  const chip = document.createElement('div');
  chip.textContent = theme.chip;
  chip.style.cssText = `position:absolute;top:4px;left:6px;font-size:6px;font-weight:900;letter-spacing:.18em;color:${theme.border};background:${theme.chipBg};padding:1px 4px;border-radius:4px;border:1px solid ${theme.border}44;`;
  box.appendChild(chip);

  const top = document.createElement('div');
  top.textContent = sub;
  top.style.cssText = `position:relative;margin-top:4px;font-size:6.5px;font-weight:900;letter-spacing:.14em;color:${theme.border};line-height:1;margin-bottom:3px;`;
  const main = document.createElement('div');
  main.textContent = label;
  main.style.cssText =
    `position:relative;font-size:10.5px;font-weight:900;letter-spacing:.14em;color:${theme.text};line-height:1;`;
  box.appendChild(top);
  box.appendChild(main);

  const tailWrap = document.createElement('div');
  tailWrap.style.cssText = 'width:18px;height:10px;position:relative;display:flex;justify-content:center;';
  const tailBorder = document.createElement('div');
  tailBorder.setAttribute('aria-hidden', 'true');
  tailBorder.style.cssText = `width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:${TAIL_H}px solid ${theme.border};`;
  const tailFill = document.createElement('div');
  tailFill.setAttribute('aria-hidden', 'true');
  tailFill.style.cssText = `position:absolute;top:1px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #ffffff;`;
  tailWrap.appendChild(tailBorder);
  tailWrap.appendChild(tailFill);

  wrap.appendChild(box);
  wrap.appendChild(tailWrap);

  return { wrap, WRAP_W, TAIL_H, BOX_H };
}

/** 지도 마커 — 출발/도착 반투명 흰 말풍선 (모바일 전역 SSOT) */
function buildFolderTabPinShell(
  label: string,
  kind: MapBadgeRouteKind,
  pointerEvents: 'auto' | 'none',
  accent?: string,
): { wrap: HTMLDivElement; WRAP_W: number; TAIL_H: number; BOX_H: number; ANCHOR_Y: number } {
  const balloonKind =
    kind === 'departure' ? 'departure' : kind === 'destination' ? 'destination' : 'generic';
  const routeKind = balloonKind === 'generic' ? 'departure' : balloonKind;
  const opts = routeEndpointBalloonOpts(routeKind, {
    pointerEvents,
    title: label,
    ...(accent ? { accent } : {}),
  });
  const el = createFutureBalloonMarkerElement(opts);
  const dim = routeEndpointBalloonDimensions({
    kind: routeKind,
    ...(accent ? { accent } : {}),
  });
  el.setAttribute('data-ilk-map-badge', 'futureBalloon');
  el.setAttribute('data-ilk-panel-variant', 'translucentWhite');
  return {
    wrap: el,
    WRAP_W: dim.w,
    TAIL_H: dim.tailH,
    BOX_H: dim.h,
    ANCHOR_Y: dim.anchorY,
  };
}

function buildRouteEndpointBadgeIcon(
  maps: any,
  opts: {
    kind: 'departure' | 'destination';
    label: string;
    pointerEvents: 'auto' | 'none';
    badgeStyle?: MapBadgeStyle;
    accent?: 'personal' | 'corporate' | string;
  },
): { content: HTMLElement; anchor: any } {
  const { kind, label, pointerEvents, accent } = opts;
  const badgeKind = resolveMapBadgeKind(label, kind);
  const accentHex =
    typeof accent === 'string' && accent.startsWith('#')
      ? accent
      : accent === 'corporate'
        ? '#f59e0b'
        : accent === 'personal'
          ? '#22d3ee'
          : undefined;
  const shell = buildFolderTabPinShell(label, badgeKind, pointerEvents, accentHex);
  return { content: shell.wrap, anchor: new maps.Point(shell.WRAP_W / 2, shell.ANCHOR_Y) };
}

/**
 * @deprecated buildRouteEndpointBadgeIcon 로 통일
 */
function buildErrandRouteLabeledBadgeIcon(
  maps: any,
  kind: 'departure' | 'destination',
  pointerEvents: 'auto' | 'none' = 'auto',
  accent?: 'personal' | 'corporate',
): { content: HTMLElement; anchor: any } {
  return buildRouteEndpointBadgeIcon(maps, {
    kind,
    label: kind === 'departure' ? '출발지' : '도착지',
    pointerEvents,
    accent,
  });
}

/**
 * 공중거리 점선 + 서버 polyline 실선(단일 색). Naver overlay 는 GPU 합성.
 * 길찾기 네트워크는 여기서 하지 않는다. `enableUserGps===true` 일 때만 희소 GPS.
 */
function addLogisticsDualRouteOverlays(
  maps: any,
  map: any,
  from: MapCoords,
  to: MapCoords,
  roadRaw: unknown,
  brandColor: string,
  _brandTo?: string,
  opts?: { fitBounds?: boolean },
): Array<{ setMap?: (m: null) => void }> {
  const overlays: Array<{ setMap?: (m: null) => void }> = [];
  const guide = buildStraightGuideEndpoints(from, to);
  const pFrom = new maps.LatLng(from.lat, from.lng);
  const pTo = new maps.LatLng(to.lat, to.lng);
  const stroke = String(brandColor || '#5eead4');

  const parsedRoad = parseUiRouteCoordinates(roadRaw);
  const hasRoad = hasServerNaviRoad(parsedRoad);
  const pathPts: LogisticsLatLng[] = hasRoad
    ? snapUiRouteToEndpoints(parsedRoad, from, to)
    : [];

  if (guide) {
    if (hasRoad) {
      const crow = new maps.Polyline({
        map,
        path: [
          new maps.LatLng(guide[0].lat, guide[0].lng),
          new maps.LatLng(guide[1].lat, guide[1].lng),
        ],
        strokeWeight: STRAIGHT_GUIDE_STROKE.weight,
        strokeColor: STRAIGHT_GUIDE_STROKE.color,
        strokeOpacity: STRAIGHT_GUIDE_STROKE.opacity,
        strokeStyle: 'shortdash',
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
        zIndex: STRAIGHT_GUIDE_STROKE.zIndex,
      });
      overlays.push(crow);
    } else {
      overlays.push(
        new maps.Polyline({
          map,
          path: [
            new maps.LatLng(guide[0].lat, guide[0].lng),
            new maps.LatLng(guide[1].lat, guide[1].lng),
          ],
          strokeWeight: STRAIGHT_ROUTE_STROKE.weight,
          strokeColor: stroke,
          strokeOpacity: STRAIGHT_ROUTE_STROKE.opacity,
          strokeStyle: 'solid',
          strokeLineCap: 'round',
          strokeLineJoin: 'round',
          zIndex: STRAIGHT_ROUTE_STROKE.zIndex,
        }),
      );
    }
  }

  if (hasRoad) {
    const roadPath = pathPts.map((p) => new maps.LatLng(p.lat, p.lng));
    overlays.push(
      new maps.Polyline({
        map,
        path: roadPath,
        strokeWeight: TMAP_ROAD_STROKE.casingWeight,
        strokeColor: TMAP_ROAD_STROKE.casingColor,
        strokeOpacity: TMAP_ROAD_STROKE.casingOpacity,
        strokeStyle: 'solid',
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
        zIndex: TMAP_ROAD_STROKE.casingZIndex,
      }),
    );
    overlays.push(
      new maps.Polyline({
        map,
        path: roadPath,
        strokeWeight: TMAP_ROAD_STROKE.weight,
        strokeColor: stroke,
        strokeOpacity: TMAP_ROAD_STROKE.opacity,
        strokeStyle: 'solid',
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
        zIndex: TMAP_ROAD_STROKE.zIndex,
      }),
    );
  }

  if (opts?.fitBounds !== false) {
    try {
      const bounds = new maps.LatLngBounds();
      bounds.extend(pFrom);
      bounds.extend(pTo);
      for (const p of pathPts) bounds.extend(new maps.LatLng(p.lat, p.lng));
      map.fitBounds(bounds, { top: 64, right: 36, bottom: 56, left: 36 });
    } catch {
      try {
        const bounds = new maps.LatLngBounds();
        bounds.extend(pFrom);
        bounds.extend(pTo);
        map.fitBounds(bounds);
      } catch {
        /* ignore */
      }
    }
  }

  return overlays;
}

export const initStraightLineTwoPointMap = (
  container: HTMLElement,
  fromCoords: MapCoords,
  toCoords: MapCoords,
  pinLabels?: RoutePinLabels | null,
): StraightLineTwoPointHandle | null => {
  const naver = (window as any).naver;
  if (!naver?.maps) return null;
  const maps = naver.maps;
  const EV = maps.Event;

  clearMapContainer(container);
  container.style.boxSizing = 'border-box';
  container.style.width = '100%';

  const pFrom = new maps.LatLng(fromCoords.lat, fromCoords.lng);
  const pTo = new maps.LatLng(toCoords.lat, toCoords.lng);

  const bounds = new maps.LatLngBounds();
  bounds.extend(pFrom);
  bounds.extend(pTo);

  const mid = centerFromLatLngBounds(bounds);
  const mapCenter =
    Number.isFinite(mid.lat) && Number.isFinite(mid.lng)
      ? new maps.LatLng(mid.lat, mid.lng)
      : new maps.LatLng((fromCoords.lat + toCoords.lat) / 2, (fromCoords.lng + toCoords.lng) / 2);

  const map = new maps.Map(container, {
    center: mapCenter,
    zoom: levelToNaverZoom(5),
    draggable: true,
    pinchZoom: true,
    scrollWheel: false,
    keyboardShortcuts: true,
    disableDoubleClickZoom: false,
    zoomControl: true,
  });
  try {
    map.setOptions?.({
      draggable: true,
      pinchZoom: true,
      scrollWheel: false,
    });
  } catch {
    /* ignore */
  }
  patchMapRelayout(map);
  attachNaverMapRelayoutGestureGuard(map);

  const oa = String(pinLabels?.originAddress || '').trim();
  const da = String(pinLabels?.destinationAddress || '').trim();
  const useRoutePins = !!oa && !!da;
  const routeAccent = pinLabels?.registrantAccent;
  const badgeStyle = pinLabels?.badgeStyle;

  const lineAccent =
    routeAccent === 'corporate' ? '#c084fc' : routeAccent === 'personal' ? '#5eead4' : '#38bdf8';
  const naviMode = pinLabels?.routeDrawMode === 'navi';
  const routeOverlays = naviMode
    ? addLogisticsDualRouteOverlays(
        maps,
        map,
        fromCoords,
        toCoords,
        pinLabels?.uiRouteCoordinates,
        lineAccent,
      )
    : (() => {
        const overlays: Array<{ setMap?: (m: null) => void }> = [];
        overlays.push(
          new maps.Polyline({
            map,
            path: [pFrom, pTo],
            strokeWeight: STRAIGHT_ROUTE_STROKE.weight,
            strokeColor: lineAccent,
            strokeOpacity: STRAIGHT_ROUTE_STROKE.opacity,
            strokeStyle: 'solid',
            strokeLineCap: 'round',
            strokeLineJoin: 'round',
            zIndex: STRAIGHT_ROUTE_STROKE.zIndex,
          }),
        );
        try {
          map.fitBounds(bounds, { top: 64, right: 36, bottom: 56, left: 36 });
        } catch {
          try {
            map.fitBounds(bounds);
          } catch {
            /* ignore */
          }
        }
        return overlays;
      })();

  /** ?? ?????????? ??? connector ????? ???? ?????????????*/
  const hideEndpointDots = badgeStyle === 'folderTab';
  let mkFromDot: any = null;
  let mkToDot: any = null;
  if (!hideEndpointDots) {
    function buildEndpointDotIcon(): { content: HTMLElement; anchor: any } {
      const dot = document.createElement('div');
      dot.style.cssText = `width:11px;height:11px;border-radius:9999px;background:${lineAccent};border:2px solid #ffffff;box-shadow:0 0 0 1px rgba(15,23,42,0.55),0 0 8px rgba(15,23,42,0.55);box-sizing:border-box;pointer-events:none;`;
      return { content: dot, anchor: new maps.Point(5.5, 5.5) };
    }
    const dotFromIcon = buildEndpointDotIcon();
    const dotToIcon = buildEndpointDotIcon();
    mkFromDot = new maps.Marker({
      position: pFrom,
      map,
      clickable: false,
      zIndex: 115,
      icon: { content: dotFromIcon.content, anchor: dotFromIcon.anchor },
    });
    mkToDot = new maps.Marker({
      position: pTo,
      map,
      clickable: false,
      zIndex: 115,
      icon: { content: dotToIcon.content, anchor: dotToIcon.anchor },
    });
  }

  let mkFrom: any = null;
  let mkTo: any = null;
  const clickListeners: unknown[] = [];
  let infoWin: any = null;

  if (useRoutePins) {
    const fromLabeled = buildRouteEndpointBadgeIcon(maps, {
      kind: 'departure',
      label: '출발지',
      pointerEvents: 'auto',
      badgeStyle,
      accent: routeAccent,
    });
    const toLabeled = buildRouteEndpointBadgeIcon(maps, {
      kind: 'destination',
      label: '도착지',
      pointerEvents: 'auto',
      badgeStyle,
      accent: routeAccent,
    });
    mkFrom = new maps.Marker({
      position: pFrom,
      map,
      clickable: true,
      zIndex: 120,
      icon: {
        content: fromLabeled.content,
        anchor: fromLabeled.anchor,
      },
    });
    mkTo = new maps.Marker({
      position: pTo,
      map,
      clickable: true,
      zIndex: 119,
      icon: {
        content: toLabeled.content,
        anchor: toLabeled.anchor,
      },
    });
    infoWin = new maps.InfoWindow({
      borderWidth: 0,
      backgroundColor: 'transparent',
      anchorSize: new maps.Size(16, 16),
      anchorSkew: true,
    });
    const routeInfoState: RouteInfoToggleState = { openKey: null };
    try {
      clickListeners.push(
        bindRouteEndpointInfoToggle(
          EV,
          map,
          infoWin,
          mkFrom,
          'from',
          '출발지',
          oa,
          routeInfoState,
          badgeStyle,
          routeAccent,
        ),
      );
      clickListeners.push(
        bindRouteEndpointInfoToggle(
          EV,
          map,
          infoWin,
          mkTo,
          'to',
          '도착지',
          da,
          routeInfoState,
          badgeStyle,
          routeAccent,
        ),
      );
    } catch {
      /* ignore */
    }
  } else {
    const fromLabeled = buildRouteEndpointBadgeIcon(maps, {
      kind: 'departure',
      label: '출발지',
      pointerEvents: 'none',
      badgeStyle,
      accent: routeAccent,
    });
    const toLabeled = buildRouteEndpointBadgeIcon(maps, {
      kind: 'destination',
      label: '도착지',
      pointerEvents: 'none',
      badgeStyle,
      accent: routeAccent,
    });
    mkFrom = new maps.Marker({
      position: pFrom,
      map,
      clickable: false,
      zIndex: 120,
      icon: {
        content: fromLabeled.content,
        anchor: fromLabeled.anchor,
      },
    });
    mkTo = new maps.Marker({
      position: pTo,
      map,
      clickable: false,
      zIndex: 119,
      icon: {
        content: toLabeled.content,
        anchor: toLabeled.anchor,
      },
    });
  }

  /** ???? map idle ?? relayout ??? ?????HTML ??????? ??? ???? ????????? */
  const wantGps = pinLabels?.enableUserGps === true;
  const staticUser = pinLabels?.staticUserCoords;
  const hasStaticUser =
    !wantGps &&
    staticUser &&
    Number.isFinite(Number(staticUser.lat)) &&
    Number.isFinite(Number(staticUser.lng)) &&
    !(Number(staticUser.lat) === 0 && Number(staticUser.lng) === 0);

  let mkStaticUser: any = null;
  if (hasStaticUser) {
    try {
      const { root } = buildGoldGpsSvgOverlay(
        routeAccent === 'corporate' ? 'corporate' : 'routeSky',
      );
      mkStaticUser = new maps.Marker({
        position: new maps.LatLng(Number(staticUser!.lat), Number(staticUser!.lng)),
        map,
        clickable: false,
        zIndex: 210,
        icon: {
          content: root,
          anchor: new maps.Point(18, 18),
        },
      });
      try {
        pinLabels?.onUserGpsActiveChange?.(true);
      } catch {
        /* ignore */
      }
      try {
        const b2 = new maps.LatLngBounds();
        b2.extend(pFrom);
        b2.extend(pTo);
        b2.extend(new maps.LatLng(Number(staticUser!.lat), Number(staticUser!.lng)));
        map.fitBounds(b2);
      } catch {
        /* ignore */
      }
    } catch {
      /* ignore */
    }
  }

  const stopGpsWatch = wantGps
    ? startNaverMapUserGpsWatch(map, maps, {
        accent: routeAccent,
        zIndex: 210,
        onActiveChange: pinLabels?.onUserGpsActiveChange,
      })
    : () => {};

  scheduleMapRelayout(map);
  /** fitBounds ?? ?????HTML ????????? ???????? ?????rAF ????????*/
  const snap = () => {
    try {
      map.relayout?.();
    } catch {
      /* ignore */
    }
  };
  requestAnimationFrame(() => requestAnimationFrame(snap));
  window.setTimeout(snap, 280);

  const dispose = () => {
    stopGpsWatch();
    try {
      mkStaticUser?.setMap?.(null);
    } catch {
      /* ignore */
    }
    for (const L of clickListeners) {
      try {
        if (L != null && EV?.removeListener) EV.removeListener(L);
      } catch {
        /* ignore */
      }
    }
    try {
      infoWin?.close?.();
    } catch {
      /* ignore */
    }
    try {
      const zt = (map as any).__ilkkunZoomBumpTimer as number | null | undefined;
      if (zt != null) window.clearTimeout(zt);
    } catch {
      /* ignore */
    }
    try {
      for (const o of routeOverlays) o.setMap?.(null);
    } catch {
      /* ignore */
    }
    try {
      mkFrom?.setMap?.(null);
    } catch {
      /* ignore */
    }
    try {
      mkTo?.setMap?.(null);
    } catch {
      /* ignore */
    }
    try {
      mkFromDot?.setMap?.(null);
    } catch {
      /* ignore */
    }
    try {
      mkToDot?.setMap?.(null);
    } catch {
      /* ignore */
    }
    destroyNaverMapInstance(map, container);
  };

  return { map, dispose };
};

/** ?? ?? ?????????? ??? (??? ?? ????????????? ??? ?? */
export const ERRAND_PROGRESS_ROUTE_PAIR_COLORS = [
  '#22d3ee',
  '#f59e0b',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#60a5fa',
  '#f472b6',
  '#facc15',
] as const;

export type StraightLineMultiRouteLeg = {
  id?: string;
  from: MapCoords;
  to: MapCoords;
  originAddress?: string;
  destinationAddress?: string;
  /** ??? ?????????? */
  pairColor?: string;
  uiRouteCoordinates?: Array<{ lat: number; lng: number } | [number, number]>;
};

export type StraightLineMultiRouteOptions = {
  enableUserGps?: boolean;
  /** AI FGS 캐시 — WebView GPS watch 없이 내 위치 핀 */
  staticUserCoords?: { lat: number; lng: number } | null;
  onUserGpsActiveChange?: (active: boolean) => void;
  registrantAccent?: 'personal' | 'corporate';
};

/** ????????? ???????????? ?????, ??/????? ????????(???=??) */
const ERRAND_DESTINATION_LABEL_COLOR = '#ef4444';

function buildPairColoredRouteBadge(
  maps: any,
  kind: 'departure' | 'destination',
  pairIndex: number,
  pairColor: string,
  showRouteNumber = false,
): { content: HTMLElement; anchor: any } {
  const routeNo = pairIndex + 1;
  const opts = routeEndpointBalloonOpts(kind, { accent: pairColor, pointerEvents: 'auto' });
  const el = createFutureBalloonMarkerElement(opts);
  const dim = routeEndpointBalloonDimensions({ kind, accent: pairColor });
  el.setAttribute('data-ilk-map-badge', 'futureBalloon');
  el.setAttribute('data-ilk-panel-variant', 'translucentWhite');

  let content: HTMLElement = el;
  let numH = 0;
  if (showRouteNumber && kind === 'departure') {
    const wrap = document.createElement('div');
    wrap.style.cssText =
      'display:flex;flex-direction:column;align-items:center;pointer-events:auto;';
    const numPill = document.createElement('div');
    numPill.textContent = String(routeNo);
    numPill.style.cssText = [
      'min-width:18px;height:18px;padding:0 5px',
      'margin-bottom:3px',
      'display:flex;align-items:center;justify-content:center',
      'border-radius:9999px',
      `border:2px solid ${pairColor}`,
      'background:#ffffff',
      `color:${pairColor}`,
      'font:900 10px/1 -apple-system,sans-serif',
      'box-sizing:border-box',
      'box-shadow:0 1px 4px rgba(0,0,0,.22)',
    ].join(';');
    wrap.appendChild(numPill);
    wrap.appendChild(el);
    content = wrap;
    numH = 21;
  }

  const anchor = new maps.Point(dim.w / 2, numH + dim.anchorY);
  return { content, anchor };
}

/**
 * ???????? ??? ?? N??????????? + ??? ??? + ?????????? 1??
 */
export const initStraightLineMultiRouteMap = (
  container: HTMLElement,
  legs: ReadonlyArray<StraightLineMultiRouteLeg>,
  opts?: StraightLineMultiRouteOptions | null,
): StraightLineTwoPointHandle | null => {
  const naver = (window as any).naver;
  if (!naver?.maps || !legs?.length) return null;
  const maps = naver.maps;
  const EV = maps.Event;

  clearMapContainer(container);
  container.style.boxSizing = 'border-box';
  container.style.width = '100%';

  const bounds = new maps.LatLngBounds();
  const resolved = legs
    .map((leg, i) => {
      const from = leg?.from;
      const to = leg?.to;
      if (
        !from ||
        !to ||
        !Number.isFinite(from.lat) ||
        !Number.isFinite(from.lng) ||
        !Number.isFinite(to.lat) ||
        !Number.isFinite(to.lng)
      ) {
        return null;
      }
      const color =
        String(leg.pairColor || '').trim() ||
        ERRAND_PROGRESS_ROUTE_PAIR_COLORS[i % ERRAND_PROGRESS_ROUTE_PAIR_COLORS.length];
      const pFrom = new maps.LatLng(from.lat, from.lng);
      const pTo = new maps.LatLng(to.lat, to.lng);
      bounds.extend(pFrom);
      bounds.extend(pTo);
      for (const p of parseUiRouteCoordinates(leg.uiRouteCoordinates)) {
        bounds.extend(new maps.LatLng(p.lat, p.lng));
      }
      return { ...leg, color, pFrom, pTo, index: i };
    })
    .filter(Boolean) as Array<
    StraightLineMultiRouteLeg & {
      color: string;
      pFrom: any;
      pTo: any;
      index: number;
    }
  >;
  if (!resolved.length) return null;

  const mid = centerFromLatLngBounds(bounds);
  const mapCenter =
    Number.isFinite(mid.lat) && Number.isFinite(mid.lng)
      ? new maps.LatLng(mid.lat, mid.lng)
      : resolved[0].pFrom;

  const map = new maps.Map(container, {
    center: mapCenter,
    zoom: levelToNaverZoom(5),
    draggable: true,
    pinchZoom: true,
    scrollWheel: false,
    keyboardShortcuts: true,
    disableDoubleClickZoom: false,
    zoomControl: true,
  });
  try {
    map.setOptions?.({
      draggable: true,
      pinchZoom: true,
      scrollWheel: false,
    });
  } catch {
    /* ignore */
  }
  patchMapRelayout(map);
  attachNaverMapRelayoutGestureGuard(map);

  try {
    map.fitBounds(bounds, { top: 56, right: 28, bottom: 48, left: 28 });
  } catch {
    try {
      map.fitBounds(bounds);
    } catch {
      /* ignore */
    }
  }

  const overlays: Array<{ setMap?: (m: null) => void }> = [];
  const clickListeners: unknown[] = [];
  const infoWin = new maps.InfoWindow({
    borderWidth: 0,
    backgroundColor: 'transparent',
    anchorSize: new maps.Size(16, 16),
    anchorSkew: true,
  });
  const routeInfoState: RouteInfoToggleState = { openKey: null };

  for (const leg of resolved) {
    overlays.push(
      ...addLogisticsDualRouteOverlays(
        maps,
        map,
        leg.from,
        leg.to,
        leg.uiRouteCoordinates,
        leg.color,
        undefined,
        { fitBounds: false },
      ),
    );

    const mkDot = (pos: any) => {
      const dot = document.createElement('div');
      dot.style.cssText = `width:10px;height:10px;border-radius:9999px;background:${leg.color};border:2px solid #fff;box-shadow:0 0 0 1px rgba(15,23,42,.5);box-sizing:border-box;pointer-events:none;`;
      return new maps.Marker({
        position: pos,
        map,
        clickable: false,
        zIndex: 114,
        icon: { content: dot, anchor: new maps.Point(5, 5) },
      });
    };
    overlays.push(mkDot(leg.pFrom), mkDot(leg.pTo));

    const showRouteNumber = resolved.length > 1;
    const fromLabeled = buildPairColoredRouteBadge(
      maps,
      'departure',
      leg.index,
      leg.color,
      showRouteNumber,
    );
    const toLabeled = buildPairColoredRouteBadge(maps, 'destination', leg.index, leg.color, false);
    const mkFrom = new maps.Marker({
      position: leg.pFrom,
      map,
      clickable: true,
      zIndex: 120 + leg.index,
      icon: { content: fromLabeled.content, anchor: fromLabeled.anchor },
    });
    const mkTo = new maps.Marker({
      position: leg.pTo,
      map,
      clickable: true,
      zIndex: 119 + leg.index,
      icon: { content: toLabeled.content, anchor: toLabeled.anchor },
    });
    overlays.push(mkFrom, mkTo);

    const oa = String(leg.originAddress || '').trim() || `?? ${leg.index + 1}`;
    const da = String(leg.destinationAddress || '').trim() || `??? ${leg.index + 1}`;
    try {
      clickListeners.push(
        bindRouteEndpointInfoToggle(
          EV,
          map,
          infoWin,
          mkFrom,
          `from-${leg.index}`,
          `출발 ${leg.index + 1}`,
          oa,
          routeInfoState,
          undefined,
          leg.color,
        ),
      );
      clickListeners.push(
        bindRouteEndpointInfoToggle(
          EV,
          map,
          infoWin,
          mkTo,
          `to-${leg.index}`,
          `도착 ${leg.index + 1}`,
          da,
          routeInfoState,
          undefined,
          leg.color,
        ),
      );
    } catch {
      /* ignore */
    }
  }

  const wantGps = opts?.enableUserGps === true;
  const staticUser = opts?.staticUserCoords;
  const hasStaticUser =
    !wantGps &&
    staticUser &&
    Number.isFinite(Number(staticUser.lat)) &&
    Number.isFinite(Number(staticUser.lng)) &&
    !(Number(staticUser.lat) === 0 && Number(staticUser.lng) === 0);

  let mkStaticUser: any = null;
  if (hasStaticUser) {
    try {
      const { root } = buildGoldGpsSvgOverlay(
        opts?.registrantAccent === 'corporate' ? 'corporate' : 'routeSky',
      );
      mkStaticUser = new maps.Marker({
        position: new maps.LatLng(Number(staticUser!.lat), Number(staticUser!.lng)),
        map,
        clickable: false,
        zIndex: 210,
        icon: {
          content: root,
          anchor: new maps.Point(18, 18),
        },
      });
      overlays.push(mkStaticUser);
      try {
        opts?.onUserGpsActiveChange?.(true);
      } catch {
        /* ignore */
      }
      try {
        const b2 = new maps.LatLngBounds();
        for (const leg of resolved) {
          b2.extend(leg.pFrom);
          b2.extend(leg.pTo);
        }
        b2.extend(new maps.LatLng(Number(staticUser!.lat), Number(staticUser!.lng)));
        map.fitBounds(b2, { top: 56, right: 28, bottom: 48, left: 28 });
      } catch {
        /* ignore */
      }
    } catch {
      /* ignore */
    }
  }

  const stopGpsWatch = wantGps
    ? startNaverMapUserGpsWatch(map, maps, {
        accent: opts?.registrantAccent,
        zIndex: 210,
        onActiveChange: opts?.onUserGpsActiveChange,
      })
    : () => {};

  scheduleMapRelayout(map);
  const snap = () => {
    try {
      map.relayout?.();
    } catch {
      /* ignore */
    }
  };
  requestAnimationFrame(() => requestAnimationFrame(snap));
  window.setTimeout(snap, 280);

  const dispose = () => {
    stopGpsWatch();
    for (const L of clickListeners) {
      try {
        if (L != null && EV?.removeListener) EV.removeListener(L);
      } catch {
        /* ignore */
      }
    }
    try {
      infoWin?.close?.();
    } catch {
      /* ignore */
    }
    for (const o of overlays) {
      try {
        o?.setMap?.(null);
      } catch {
        /* ignore */
      }
    }
    destroyNaverMapInstance(map, container);
  };

  return { map, dispose };
};

export type GpsMoveOptions = {
  speedMps?: number | null;
};

export type RouteMapHandle = {
  map: unknown;
  moveGpsMarker: (pos: MapCoords, opts?: GpsMoveOptions) => void;
  dispose?: () => void;
};

/** `initMapWithRoute` ??? ???? ?? ??? ???????? ????? ??? */
export type InitMapWithRouteOptions = {
  omitDestination?: boolean;
};

export const initMapWithRoute = (
  container: HTMLElement,
  fromCoords: MapCoords,
  toCoords: MapCoords,
  _routePath: MapCoords[],
  pinLabels?: RoutePinLabels,
  mapOpts?: InitMapWithRouteOptions,
): RouteMapHandle | null => {
  try {
    const naver = (window as any).naver;
    const maps = naver?.maps;
    const MapCtor = maps?.Map;
    if (!maps || typeof MapCtor !== 'function' || !maps.Event) {
      return null;
    }
    const EV = maps.Event;

    clearMapContainer(container);
    container.style.boxSizing = 'border-box';
    container.style.width = '100%';
    container.style.minHeight = container.style.minHeight || '320px';
    container.style.height = container.style.height || '350px';

    const pFrom = new maps.LatLng(fromCoords.lat, fromCoords.lng);
    const pTo = new maps.LatLng(toCoords.lat, toCoords.lng);
    const omitDestination = mapOpts?.omitDestination === true;

    let mapCenter: InstanceType<typeof maps.LatLng>;
    if (omitDestination) {
      mapCenter = pFrom;
    } else {
      const b0 = new maps.LatLngBounds();
      b0.extend(pFrom);
      b0.extend(pTo);
      const mid = centerFromLatLngBounds(b0);
      mapCenter =
        Number.isFinite(mid.lat) && Number.isFinite(mid.lng)
          ? new maps.LatLng(mid.lat, mid.lng)
          : new maps.LatLng((fromCoords.lat + toCoords.lat) / 2, (fromCoords.lng + toCoords.lng) / 2);
    }

    const map = new MapCtor(container, {
      center: mapCenter,
      zoom: levelToNaverZoom(omitDestination ? 6 : 5),
      draggable: true,
      zoomControl: true,
    });
    patchMapRelayout(map);
    attachNaverMapRelayoutGestureGuard(map);
    if (!omitDestination) {
      const bounds = new maps.LatLngBounds();
      bounds.extend(pFrom);
      bounds.extend(pTo);
      map.fitBounds(bounds);
    }

    let mapGestureLock = false;
    let pendingGps: MapCoords | null = null;
    let pendingGpsOpts: GpsMoveOptions | undefined;
    let idleUnlockTimer: number | null = null;
    const GESTURE_IDLE_MS = 680;

    if (!omitDestination) {
      new maps.Polyline({
        map,
        path: [pFrom, pTo],
        strokeWeight: 3,
        strokeColor: '#1e3a8a',
        strokeOpacity: 0.85,
        strokeStyle: 'solid',
      });
    }

    const mkFrom = new maps.Marker({ position: pFrom, map, clickable: true });
    const mkTo = omitDestination ? null : new maps.Marker({ position: pTo, map, clickable: true });

    if (pinLabels?.originAddress) {
      const info = new maps.InfoWindow({
        borderWidth: 0,
        backgroundColor: 'transparent',
        anchorSize: new maps.Size(16, 16),
        anchorSkew: true,
      });
      const routeInfoState: RouteInfoToggleState = { openKey: null };
      bindRouteEndpointInfoToggle(
        EV,
        map,
        info,
        mkFrom,
        'from',
        omitDestination ? '근무지' : '출발지',
        pinLabels.originAddress,
        routeInfoState,
      );
      if (!omitDestination && mkTo && pinLabels.destinationAddress) {
        bindRouteEndpointInfoToggle(
          EV,
          map,
          info,
          mkTo,
          'to',
          '도착지',
          pinLabels.destinationAddress,
          routeInfoState,
        );
      }
    }

    const { root: gpsRoot, setHeading } = buildGoldGpsSvgOverlay();
    let gpsMarkerOnMap = false;
    const gpsMarker = new maps.Marker({
      map: null,
      position: pFrom,
      icon: {
        content: gpsRoot,
        anchor: new maps.Point(18, 18),
      },
      zIndex: 210,
      clickable: false,
    });
  let lastGpsSent: MapCoords | null = null;
  let lastGpsSentAt = 0;
  let bearingAnchor: MapCoords | null = null;

  const MIN_MOVE_FOR_BEARING_M = 22;
  const MIN_POS_MOVE_FOR_OVERLAY_M = 13;
  const STATIONARY_OVERLAY_REFRESH_MS = 120_000;

  let gpsOverlayRaf: number | null = null;
  let pendingGpsLatLng: any = null;
  const flushGpsOverlayPosition = () => {
    gpsOverlayRaf = null;
    if (pendingGpsLatLng == null) return;
    const ll = pendingGpsLatLng;
    pendingGpsLatLng = null;
    try {
      gpsMarker.setPosition(ll);
    } catch {
      /* ignore */
    }
  };
  const scheduleGpsOverlayPosition = (lat: number, lng: number) => {
    pendingGpsLatLng = new maps.LatLng(lat, lng);
    if (gpsOverlayRaf != null) return;
    gpsOverlayRaf = requestAnimationFrame(flushGpsOverlayPosition);
  };

  const applyGpsMarkerMove = (pos: MapCoords, _opts?: GpsMoveOptions): void => {
    if (bearingAnchor == null) {
      bearingAnchor = { lat: pos.lat, lng: pos.lng };
      setHeading(0);
    } else {
      const distFromAnchor = haversineMetersQuick(bearingAnchor, pos);
      if (distFromAnchor >= MIN_MOVE_FOR_BEARING_M) {
        const brg = bearingDegrees(bearingAnchor, pos);
        setHeading(brg);
        bearingAnchor = { lat: pos.lat, lng: pos.lng };
      }
    }

    const now = Date.now();
    if (lastGpsSent != null) {
      const distSinceSent = haversineMetersQuick(lastGpsSent, pos);
      const sinceMs = now - lastGpsSentAt;
      const movedEnough = distSinceSent >= MIN_POS_MOVE_FOR_OVERLAY_M;
      const driftRefresh = sinceMs >= STATIONARY_OVERLAY_REFRESH_MS;
      if (!movedEnough && !driftRefresh) {
        return;
      }
    }
    lastGpsSentAt = now;
    lastGpsSent = { lat: pos.lat, lng: pos.lng };
    scheduleGpsOverlayPosition(pos.lat, pos.lng);
  };

  const moveGpsMarker = (pos: MapCoords, opts?: GpsMoveOptions): void => {
    if (mapGestureLock) {
      pendingGps = pos;
      pendingGpsOpts = opts;
      return;
    }
    applyGpsMarkerMove(pos, opts);
  };

  const ensureGpsMarkerVisible = () => {
    if (gpsMarkerOnMap) return;
    gpsMarkerOnMap = true;
    try {
      gpsMarker.setMap(map);
    } catch {
      /* ignore */
    }
  };

  const stopGpsWatch = startNaverMapUserGpsWatch(map, maps, {
    accent: pinLabels?.registrantAccent,
    onPosition: (pos) => {
      ensureGpsMarkerVisible();
      moveGpsMarker(pos);
    },
    onActiveChange: pinLabels?.onUserGpsActiveChange,
  });

  const flushPendingGps = () => {
    if (pendingGps == null) return;
    const p = pendingGps;
    const o = pendingGpsOpts;
    pendingGps = null;
    pendingGpsOpts = undefined;
    applyGpsMarkerMove(p, o);
  };

  const cancelGestureIdleUnlock = () => {
    if (idleUnlockTimer != null) {
      window.clearTimeout(idleUnlockTimer);
      idleUnlockTimer = null;
    }
  };

  const scheduleGestureUnlockAfterIdle = () => {
    cancelGestureIdleUnlock();
    idleUnlockTimer = window.setTimeout(() => {
      idleUnlockTimer = null;
      mapGestureLock = false;
      flushPendingGps();
    }, GESTURE_IDLE_MS);
  };

  try {
    EV.addListener(map, 'dragstart', () => {
      mapGestureLock = true;
      cancelGestureIdleUnlock();
    });
    EV.addListener(map, 'zoom_changed', () => {
      mapGestureLock = true;
      cancelGestureIdleUnlock();
    });
    EV.addListener(map, 'idle', () => {
      if (mapGestureLock) {
        scheduleGestureUnlockAfterIdle();
      }
    });
  } catch {
    /* ignore */
  }

    scheduleMapRelayout(map);

    return {
      map,
      moveGpsMarker,
      dispose: () => {
        stopGpsWatch();
        cancelGestureIdleUnlock();
        if (gpsOverlayRaf != null) {
          cancelAnimationFrame(gpsOverlayRaf);
          gpsOverlayRaf = null;
        }
        try {
          gpsMarker.setMap(null);
        } catch {
          /* ignore */
        }
      },
    };
  } catch (e) {
    console.error('[ilkkun] initMapWithRoute', e);
    return null;
  }
};

type RouteMapSingletonState = {
  host: HTMLDivElement;
  inner: HTMLDivElement;
  workplaceKey: string | null;
  handle: RouteMapHandle | null;
};

let routeMapSingleton: RouteMapSingletonState | null = null;

function ensureRouteMapSingletonDom(): RouteMapSingletonState {
  if (routeMapSingleton) return routeMapSingleton;
  const host = document.createElement('div');
  host.setAttribute('data-ilkkun-route-map-pool', '1');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:fixed;left:0;top:0;width:420px;height:400px;margin:0;padding:0;opacity:0;pointer-events:none;z-index:-9999;overflow:hidden;visibility:hidden;';
  const inner = document.createElement('div');
  inner.style.cssText = 'width:100%;height:100%;box-sizing:border-box;';
  host.appendChild(inner);
  document.body.appendChild(host);
  routeMapSingleton = { host, inner, workplaceKey: null, handle: null };
  return routeMapSingleton;
}

export function attachMatchRouteMapSingleton(
  target: HTMLElement,
  workplaceKey: string,
  coords: { from: MapCoords; to: MapCoords } | null,
  pinLabels: RoutePinLabels,
): RouteMapHandle | null {
  const naver = (window as any).naver;
  if (!naver?.maps) return null;

  const st = ensureRouteMapSingletonDom();
  const needNewMap = st.workplaceKey !== workplaceKey || st.handle == null;

  if (needNewMap) {
    if (!coords) return null;
    st.inner.innerHTML = '';
    const h = initMapWithRoute(st.inner, coords.from, coords.to, [], pinLabels);
    if (!h) {
      st.workplaceKey = null;
      st.handle = null;
      return null;
    }
    st.workplaceKey = workplaceKey;
    st.handle = h;
  }

  target.innerHTML = '';
  target.appendChild(st.inner);
  st.inner.style.width = '100%';
  st.inner.style.height = '100%';
  st.inner.style.minHeight = '100%';

  if (typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(() => {
      tryNaverMapRelayoutAfterContainerChange(st.handle?.map as { relayout?: () => void });
    });
  }
  return st.handle;
}

export function detachMatchRouteMapSingleton(target: HTMLElement): void {
  if (!routeMapSingleton) return;
  const { inner, host } = routeMapSingleton;
  if (!target.contains(inner)) return;
  host.appendChild(inner);
  try {
    tryNaverMapRelayoutAfterContainerChange(routeMapSingleton.handle?.map as { relayout?: () => void });
  } catch {
    /* ignore */
  }
}

export function getMatchRouteSingletonWorkplaceKey(): string | null {
  return routeMapSingleton?.workplaceKey ?? null;
}

export type MonitorMarkerInput = {
  /** ???????????????????? ID ???? ???????? setPosition ??*/
  id?: string | number;
  lat: number;
  lng: number;
  type: 'store' | 'member';
  label?: string;
  /** InfoWindow ??(????? ?? */
  detail?: string;
};

/** ???????? ???????????? ?? ??(??????) */
export type MonitorPolylineInput = {
  id: string;
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  /** errand | match ??????? ?? */
  kind?: string;
};

export type RealtimeMonitorMapUpdateOptions = {
  /** ?? false ???? ??? ???????? fitBounds, ?? ???????????? */
  fitBounds?: boolean;
  /** false ??? ?? opacity ??? ??? */
  animate?: boolean;
  /** ??????????? ?? */
  polylines?: MonitorPolylineInput[];
};

export type RealtimeMonitorMapHandle = {
  map: unknown;
  updateMarkers: (markers: MonitorMarkerInput[], opts?: RealtimeMonitorMapUpdateOptions) => void;
  dispose: () => void;
};

export type RealtimeMonitorMapInitOptions = {
  minZoom?: number;
  defaultLevel?: number;
  markerTransitionMs?: number;
  polylines?: MonitorPolylineInput[];
};

function monitorMarkerInfoHtml(type: 'store' | 'member', title: string, detail: string): string {
  const tag = type === 'store' ? '???' : '?????';
  const tagColor = type === 'store' ? '#fbbf24' : '#60a5fa';
  const t = escapeHtmlAttr(title);
  const d = escapeHtmlAttr(detail);
  const tg = escapeHtmlAttr(tag);
  return `<div style="padding:8px 10px;max-width:min(90vw,280px);border-radius:10px;background:linear-gradient(165deg,#1e293b,#0f172a);border:1px solid rgba(148,163,184,.35);box-shadow:0 8px 24px rgba(0,0,0,.45);"><div style="font-size:8px;font-weight:800;letter-spacing:.12em;color:${tagColor};margin-bottom:2px;">${tg}</div><div style="font-size:11px;font-weight:700;color:#f8fafc;margin-bottom:4px;line-height:1.3;">${t}</div><div style="font-size:10px;font-weight:500;color:#cbd5e1;line-height:1.35;white-space:pre-wrap;word-break:break-word;">${d}</div></div>`;
}

type MonitorMarkerPair = { pin: any; label: any };

type TrackedMonitorMarker = MonitorMarkerPair & {
  type: 'store' | 'member';
  infoKey: string;
  labelText: string;
  title: string;
  detail: string;
  pinClickListener: unknown;
  labelClickListener: unknown;
};

function monitorMarkerStableKey(m: MonitorMarkerInput, index: number): string {
  const id = m.id != null && String(m.id).trim() !== '' ? String(m.id).trim() : '';
  if (id) return `${m.type}:${id}`;
  return `${m.type}:anon:${index}:${m.lat}:${m.lng}`;
}

function pulseMarkerDomElements(pairs: MonitorMarkerPair[], ms: number): void {
  const roots: HTMLElement[] = [];
  for (const { pin, label } of pairs) {
    const pe = typeof pin?.getElement === 'function' ? pin.getElement() : null;
    const le = typeof label?.getElement === 'function' ? label.getElement() : null;
    if (pe instanceof HTMLElement) roots.push(pe);
    if (le instanceof HTMLElement) roots.push(le);
  }
  for (const el of roots) {
    const target =
      el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el;
    target.style.transition = `opacity ${ms}ms ease-out`;
    target.style.opacity = '0.58';
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      for (const el of roots) {
        const target =
          el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el;
        target.style.opacity = '1';
      }
    });
  });
}

/**
 * ??????????? ??: ????????? 1??? ????Map ????.
 * ??? ????????? `updateMarkers` ????????????????.
 */
export const initRealtimeMonitorMap = (
  container: HTMLElement,
  markers: MonitorMarkerInput[],
  options?: RealtimeMonitorMapInitOptions,
): RealtimeMonitorMapHandle | null => {
  const naver = (window as any).naver;
  if (!naver?.maps) return null;
  const maps = naver.maps;
  const EV = maps.Event;
  const transitionMs = Math.max(80, Math.min(400, options?.markerTransitionMs ?? 200));

  const minPx = 320;
  if (!container.style.minHeight || container.offsetHeight < minPx) {
    container.style.minHeight = `${minPx}px`;
  }
  if (!container.style.height || container.offsetHeight < minPx) {
    container.style.height = container.style.height || '400px';
  }

  clearMapContainer(container);

  const validIn = markers.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
  const defaultCenter = new maps.LatLng(37.5012, 127.0396);

  const map = new maps.Map(container, {
    center: validIn.length ? new maps.LatLng(validIn[0].lat, validIn[0].lng) : defaultCenter,
    zoom: levelToNaverZoom(options?.defaultLevel ?? (validIn.length <= 1 ? 4 : 6)),
    draggable: true,
    zoomControl: true,
  });
  patchMapRelayout(map);
  attachNaverMapRelayoutGestureGuard(map);

  const size = new maps.Size(24, 35);
  const point = new maps.Point(12, 35);
  const storeIconSpec = {
    url: MAP_MARKER_RED_URL,
    size,
    origin: new maps.Point(0, 0),
    anchor: point,
  };
  const memberIconSpec = {
    url: MAP_MARKER_STAR_URL,
    size,
    origin: new maps.Point(0, 0),
    anchor: point,
  };

  const infoWin = new maps.InfoWindow({
    borderWidth: 0,
    backgroundColor: 'transparent',
    anchorSize: new maps.Size(16, 16),
    anchorSkew: true,
  });

  const markersByKey = new Map<string, TrackedMonitorMarker>();
  const polylinesById = new Map<string, { poly: any; kind?: string }>();
  const permanentCleanups: Array<() => void> = [];
  let monitorInfoOpenKey: string | null = null;

  const strokeColorForPolyline = (kind?: string) =>
    kind === 'errand'
      ? '#34d399'
      : kind === 'match'
        ? '#38bdf8'
        : 'rgba(148,163,184,0.92)';

  const syncPolylines = (polys: MonitorPolylineInput[] | undefined) => {
    const valid = (polys || []).filter(
      (p) =>
        p?.id &&
        Number.isFinite(p.from?.lat) &&
        Number.isFinite(p.from?.lng) &&
        Number.isFinite(p.to?.lat) &&
        Number.isFinite(p.to?.lng),
    );
    const nextIds = new Set(valid.map((p) => String(p.id)));

    for (const id of [...polylinesById.keys()]) {
      if (!nextIds.has(id)) {
        try {
          polylinesById.get(id)?.poly.setMap(null);
        } catch {
          /* ignore */
        }
        polylinesById.delete(id);
      }
    }

    valid.forEach((p) => {
      const id = String(p.id);
      const path = [
        new maps.LatLng(p.from.lat, p.from.lng),
        new maps.LatLng(p.to.lat, p.to.lng),
      ];
      const color = strokeColorForPolyline(p.kind);
      const tracked = polylinesById.get(id);
      if (tracked) {
        try {
          if (typeof tracked.poly.setPath === 'function') {
            tracked.poly.setPath(path);
          }
          if (tracked.kind !== p.kind) {
            tracked.poly.setOptions({ strokeColor: color });
            tracked.kind = p.kind;
          }
        } catch {
          /* ignore */
        }
      } else {
        const poly = new maps.Polyline({
          path,
          strokeColor: color,
          strokeWeight: 4,
          strokeOpacity: 0.9,
          strokeStyle: 'solid',
          zIndex: 40,
          map,
        });
        polylinesById.set(id, { poly, kind: p.kind });
      }
    });
  };

  const attachMarkerInfo = (
    tr: TrackedMonitorMarker,
    title: string,
    detail: string,
    type: 'store' | 'member',
  ) => {
    const toggleInfo = (anchor: unknown) => {
      if (monitorInfoOpenKey === tr.infoKey) {
        try {
          infoWin.close();
        } catch {
          /* ignore */
        }
        monitorInfoOpenKey = null;
        return;
      }
      infoWin.setContent(monitorMarkerInfoHtml(type, title, detail));
      infoWin.open(map, anchor);
      monitorInfoOpenKey = tr.infoKey;
    };
    if (tr.pinClickListener != null) {
      try {
        EV.removeListener(tr.pinClickListener);
      } catch {
        /* ignore */
      }
    }
    if (tr.labelClickListener != null) {
      try {
        EV.removeListener(tr.labelClickListener);
      } catch {
        /* ignore */
      }
    }
    tr.pinClickListener = EV.addListener(tr.pin, 'click', () => toggleInfo(tr.pin));
    tr.labelClickListener = EV.addListener(tr.label, 'click', () => toggleInfo(tr.label));
  };

  const createMonitorMarker = (m: MonitorMarkerInput, pos: any, infoKey: string): TrackedMonitorMarker => {
    const spec = m.type === 'store' ? storeIconSpec : memberIconSpec;
    const wrap = document.createElement('div');
    wrap.style.cssText = `transition:opacity ${transitionMs}ms ease-out;opacity:1`;
    const img = document.createElement('img');
    img.src = spec.url;
    img.alt = '';
    img.width = 24;
    img.height = 35;
    img.style.display = 'block';
    wrap.appendChild(img);

    const pin = new maps.Marker({
      position: pos,
      map,
      clickable: true,
      icon: {
        content: wrap,
        size,
        anchor: point,
      },
      zIndex: 100,
    });

    const labText = (m.label || (m.type === 'store' ? '???' : '??')).slice(0, 24);
    const label = naverLabelMarker(map, maps, pos, labText, 48, true);
    const title = (m.label || (m.type === 'store' ? '???' : '?????')).slice(0, 48);
    const detailRaw = (m.detail || '').trim();
    const detail = detailRaw || '???????? ???? ??????.';

    const tr: TrackedMonitorMarker = {
      pin,
      label,
      type: m.type,
      infoKey,
      labelText: labText,
      title,
      detail,
      pinClickListener: null,
      labelClickListener: null,
    };
    attachMarkerInfo(tr, title, detail, m.type);
    return tr;
  };

  /** Map ?????? ???? ??????id ??? setPosition????????? */
  const syncMarkers = (
    next: MonitorMarkerInput[],
    mode: { fitBounds: boolean; animateOpacity: boolean },
  ) => {
    const valid = next.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
    const nextKeys = new Set(valid.map((m, i) => monitorMarkerStableKey(m, i)));

    for (const key of [...markersByKey.keys()]) {
      if (!nextKeys.has(key)) {
        const tr = markersByKey.get(key)!;
        try {
          if (tr.pinClickListener != null) EV.removeListener(tr.pinClickListener);
        } catch {
          /* ignore */
        }
        try {
          if (tr.labelClickListener != null) EV.removeListener(tr.labelClickListener);
        } catch {
          /* ignore */
        }
        try {
          tr.pin.setMap(null);
        } catch {
          /* ignore */
        }
        try {
          tr.label.setMap(null);
        } catch {
          /* ignore */
        }
        markersByKey.delete(key);
        if (monitorInfoOpenKey === key) {
          try {
            infoWin.close();
          } catch {
            /* ignore */
          }
          monitorInfoOpenKey = null;
        }
      }
    }

    valid.forEach((m, i) => {
      const key = monitorMarkerStableKey(m, i);
      const pos = new maps.LatLng(m.lat, m.lng);
      const labText = (m.label || (m.type === 'store' ? '???' : '??')).slice(0, 24);
      const title = (m.label || (m.type === 'store' ? '???' : '?????')).slice(0, 48);
      const detailRaw = (m.detail || '').trim();
      const detail = detailRaw || '???????? ???? ??????.';

      const tr = markersByKey.get(key);
      if (tr) {
        try {
          tr.pin.setPosition(pos);
        } catch {
          /* ignore */
        }
        try {
          tr.label.setPosition(pos);
        } catch {
          /* ignore */
        }
        if (tr.labelText !== labText) {
          const labelEl =
            typeof tr.label.getElement === 'function' ? tr.label.getElement() : null;
          if (labelEl instanceof HTMLElement) {
            labelEl.textContent = labText;
          }
          tr.labelText = labText;
        }
        if (tr.title !== title || tr.detail !== detail || tr.type !== m.type) {
          tr.title = title;
          tr.detail = detail;
          tr.type = m.type;
          attachMarkerInfo(tr, title, detail, m.type);
        }
      } else {
        markersByKey.set(key, createMonitorMarker(m, pos, key));
      }
    });

    if (mode.fitBounds && valid.length >= 2) {
      const bounds = new maps.LatLngBounds();
      valid.forEach((mm) => bounds.extend(new maps.LatLng(mm.lat, mm.lng)));
      map.fitBounds(bounds);
    }

    if (mode.animateOpacity && markersByKey.size > 0) {
      pulseMarkerDomElements([...markersByKey.values()], transitionMs);
    }
  };

  syncMarkers(markers, {
    fitBounds: validIn.length >= 2,
    animateOpacity: false,
  });
  syncPolylines(options?.polylines);

  const disposeAll = () => {
    for (const { poly } of polylinesById.values()) {
      try {
        poly.setMap(null);
      } catch {
        /* ignore */
      }
    }
    polylinesById.clear();
    for (const tr of markersByKey.values()) {
      try {
        if (tr.pinClickListener != null) EV.removeListener(tr.pinClickListener);
      } catch {
        /* ignore */
      }
      try {
        if (tr.labelClickListener != null) EV.removeListener(tr.labelClickListener);
      } catch {
        /* ignore */
      }
      try {
        tr.pin.setMap(null);
      } catch {
        /* ignore */
      }
      try {
        tr.label.setMap(null);
      } catch {
        /* ignore */
      }
    }
    markersByKey.clear();
    for (const c of permanentCleanups) {
      try {
        c();
      } catch {
        /* ignore */
      }
    }
    permanentCleanups.length = 0;
    try {
      infoWin.close();
    } catch {
      /* ignore */
    }
  };

  return {
    map,
    updateMarkers: (next, opts) => {
      const validCount = next.filter((mm) => Number.isFinite(mm.lat) && Number.isFinite(mm.lng)).length;
      const fitBounds = opts?.fitBounds === true && validCount >= 2;
      syncMarkers(next, {
        fitBounds,
        animateOpacity: opts?.animate === true,
      });
      syncPolylines(opts?.polylines);
    },
    dispose: () => {
      disposeAll();
      destroyNaverMapInstance(map, container);
    },
  };
};

/** @deprecated ???? ??? ??`initRealtimeMonitorMap` + `handle.map` ??? ?? */
export const initMapMultiMarker = (
  container: HTMLElement,
  markers: MonitorMarkerInput[],
  options?: { minZoom?: number; defaultLevel?: number },
): unknown => initRealtimeMonitorMap(container, markers, options)?.map ?? null;
