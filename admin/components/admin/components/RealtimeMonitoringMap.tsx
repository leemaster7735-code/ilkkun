import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2, MapPin } from 'lucide-react';
import { ensureNaverMapsReady, hasNaverMapClientConfigured } from '../../../services/map/naverMapsLoader';
import { mountOpenStreetMap } from './openStreetMonitoringMap';
import type { MonitorMatchArrow, MonitorTradePin, MonitorMemberPin } from '../../../services/monitoring/realtimeMonitoringPayload';
import {
  matchEndpointHtml,
  matchEndpointMarkerDimensions,
  memberLocationHtml,
  memberMarkerBadgeDimensions,
  memberPinHasActiveMatches,
  buildMatchEndpointMarkerGroups,
  matchEndpointCoordKey,
  monitorMatchEndpointPopupLine,
  monitorMemberPopupLine,
  monitorTradePinPopupLine,
  monitorTradePinUsesWidePopup,
  tradePinBadgeHtml,
  tradePinMarkerDimensions,
  MONITOR_NAVER_IW_OFFSET_Y,
  coordMatchesAnyEndpoint,
} from './openStreetMonitoringMap';
import {
  createMatchEndpointCloseDebounce,
  persistMatchEndpointPopup,
  readPersistedMatchEndpointPopup,
  clearPersistedMatchEndpointPopup,
} from '../../../services/monitoring/monitorMapPopupPersistence';
import { MONITOR_SEGMENT_LINE } from '../../../services/monitoring/realtimeMonitoringPayload';
import {
  mapViewportMaxSpanKm,
  monitorBadgeScaleFromViewportSpanKm,
  MONITOR_GANGNAM_CENTER,
  MONITOR_DEFAULT_VIEW_MAX_SPAN_KM,
  boundsForCenterMaxSpanKm,
} from '../../../services/map/monitorMapView';

interface RealtimeMonitoringMapProps {
  matchArrows: MonitorMatchArrow[];
  tradePins: MonitorTradePin[];
  memberPins?: MonitorMemberPin[];
  /** 부모에서 목록 로딩 중 */
  dataLoading?: boolean;
  dataError?: string | null;
  className?: string;
  frameless?: boolean;
  /** 분리 창: 루트를 뷰포트에 맞게 absolute로 꽉 채움(flex-1만으로는 높이 0에 가까워지는 문제 방지) */
  fillViewport?: boolean;
  /** 분리 창 등에서 창 크기 변경 시 증가 — 네이버 relayout / Leaflet invalidateSize */
  resizeSignal?: number;
}

const mapDebug = (...args: unknown[]) => {
  if (import.meta.env.DEV) {
     
    console.log('[RealtimeMonitoringMap]', ...args);
  }
};

function patchMapRelayout(map: { relayout?: () => void } | null): void {
  if (!map || typeof map.relayout === 'function') return;
  const EV = (window as unknown as { naver?: { maps?: { Event?: { trigger?: (m: unknown, ev: string) => void } } } }).naver?.maps?.Event;
  (map as { relayout: () => void }).relayout = () => {
    try {
      EV?.trigger?.(map, 'resize');
    } catch {
      /* ignore */
    }
  };
}

const RealtimeMonitoringMap: React.FC<RealtimeMonitoringMapProps> = ({
  matchArrows,
  tradePins,
  memberPins = [],
  dataLoading = false,
  dataError = null,
  className = '',
  frameless = false,
  fillViewport = false,
  resizeSignal,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapBackendRef = useRef<'naver' | 'leaflet'>('naver');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const pinMarkersRef = useRef<unknown[]>([]);
  const matchEndpointMarkersRef = useRef<unknown[]>([]);
  const memberMarkersRef = useRef<unknown[]>([]);
  const infoWindowsRef = useRef<unknown[]>([]);
  const matchPolylinesRef = useRef<unknown[]>([]);
  const updateArrowsRef = useRef<(() => void) | null>(null);
  const arrowsRef = useRef(matchArrows);
  arrowsRef.current = matchArrows;
  const memberPinsRef = useRef(memberPins);
  memberPinsRef.current = memberPins;
  const tradePinsRef = useRef(tradePins);
  tradePinsRef.current = tradePins;
  /** 출발/도착·상점핀·회원 뱃지 루트 DOM — 축척에 따라 scale */
  const badgeScaleRootElsRef = useRef<HTMLElement[]>([]);
  /** 직전에 마커를 다시 그린 시점의 데이터 시그니처 — 동일하면 5초 폴링에서 재생성 스킵(렉 방지) */
  const lastRenderedSnapRef = useRef<string>('');
  /** props가 같은 내용으로 새 참조로 들어와도 stringify는 1회만(매 렌더 stringify 비용 제거) */
  const dataSnap = useMemo(
    () => JSON.stringify({ m: matchArrows, t: tradePins, p: memberPins }),
    [matchArrows, tradePins, memberPins],
  );
  /** 네이버 클라이언트가 있으면 지도는 1회만 마운트하고 데이터는 레이어만 갱신(깜빡임·새로고침 느낌 완화) */
  const naverClientAvailable = hasNaverMapClientConfigured();

  useEffect(() => {
    if (resizeSignal === undefined) return;
    const id = requestAnimationFrame(() => {
      try {
        const map = mapInstanceRef.current as Record<string, unknown> | null;
        if (!map) return;
        (map.relayout as (() => void) | undefined)?.call(map);
        (map.invalidateSize as ((opts?: { animate?: boolean }) => void) | undefined)?.call(map, { animate: false });
        if (mapBackendRef.current === 'naver' && mapRef.current && typeof map.setSize === 'function') {
          const SizeCtor = (window as unknown as { naver?: { maps?: Record<string, unknown> } }).naver?.maps?.Size as
            | (new (w: number, h: number) => unknown)
            | undefined;
          if (SizeCtor) {
            const w = fillViewport ? Math.max(1, window.innerWidth) : Math.max(1, mapRef.current.clientWidth);
            const h = fillViewport ? Math.max(1, window.innerHeight) : Math.max(1, mapRef.current.clientHeight);
            (map.setSize as (s: unknown) => void)(new SizeCtor(w, h));
          }
        }
      } catch {
        /* ignore */
      }
    });
    return () => cancelAnimationFrame(id);
  }, [resizeSignal, fillViewport]);

  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!el || !fillViewport) return;
    el.style.setProperty('width', '100vw', 'important');
    el.style.setProperty('height', '100vh', 'important');
    el.style.setProperty('min-width', '1px', 'important');
    el.style.setProperty('min-height', '1px', 'important');
  }, [fillViewport, resizeSignal]);

  useEffect(() => {
    let isMounted = true;
    let resizeObserver: ResizeObserver | null = null;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);
        mapDebug('init 시작', { frameless, naverConfigured: hasNaverMapClientConfigured() });

        let retries = 0;
        while (!mapRef.current && retries < 20) {
          await new Promise((r) => setTimeout(r, 100));
          retries++;
        }
        if (!mapRef.current) throw new Error('지도 컨테이너를 찾을 수 없습니다.');

        if (fillViewport && mapRef.current) {
          const el = mapRef.current;
          const vw = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 800);
          const vh = Math.max(320, window.innerHeight || document.documentElement.clientHeight || 600);
          el.style.width = `${vw}px`;
          el.style.height = `${vh}px`;
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        }

        const dimWaitCap = fillViewport ? 120 : 50;
        retries = 0;
        while (mapRef.current && (mapRef.current.offsetHeight === 0 || mapRef.current.offsetWidth === 0) && retries < dimWaitCap) {
          await new Promise((r) => setTimeout(r, 100));
          retries++;
        }
        if (mapRef.current && (mapRef.current.offsetHeight === 0 || mapRef.current.offsetWidth === 0)) {
          await new Promise((r) => setTimeout(r, 300));
        }
        if (mapRef.current && (mapRef.current.offsetHeight === 0 || mapRef.current.offsetWidth === 0)) {
          const el = mapRef.current;
          const r = el.getBoundingClientRect();
          const detail = {
            offsetW: el.offsetWidth,
            offsetH: el.offsetHeight,
            clientW: el.clientWidth,
            clientH: el.clientHeight,
            rect: { w: r.width, h: r.height },
            parent: el.parentElement?.className,
          };
          mapDebug('컨테이너 0 크기', detail);
           
          console.warn('[RealtimeMonitoringMap] 지도 div 가로·세로가 0입니다. 부모 flex/높이를 확인하세요.', detail);
          throw new Error('지도 영역 크기를 가져올 수 없습니다. 실시간관제 탭을 다시 열어 주세요.');
        }

        const container = mapRef.current!;
        {
          const r = container.getBoundingClientRect();
          mapDebug('컨테이너 측정', {
            offsetW: container.offsetWidth,
            offsetH: container.offsetHeight,
            rect: { w: r.width, h: r.height },
          });
        }

        if (!hasNaverMapClientConfigured()) {
          mapDebug('백엔드: Leaflet (NCP Client ID 없음)');
          mapBackendRef.current = 'leaflet';
          const lm = await mountOpenStreetMap(container, arrowsRef.current, tradePinsRef.current, memberPinsRef.current);
          mapInstanceRef.current = lm.map as unknown;
          updateArrowsRef.current = null;
          window.setTimeout(() => lm.restoreMatchEndpointPopup(), 100);
          return;
        }

        try {
          mapDebug('ensureNaverMapsReady 호출');
          await ensureNaverMapsReady();
          mapDebug('ensureNaverMapsReady 완료', {
            hasNaver: Boolean((window as unknown as { naver?: unknown }).naver),
          });
          let guard = 0;
          while (isMounted && guard < 60) {
            const nm = (window as unknown as { naver?: { maps?: { Map?: unknown; LatLng?: unknown } } }).naver?.maps;
            if (nm && typeof nm.Map === 'function' && typeof nm.LatLng === 'function') break;
            await new Promise((r) => setTimeout(r, 50));
            guard++;
          }
        } catch (sdkErr) {
          console.warn('[RealtimeMonitoringMap] Naver SDK 실패, OpenStreetMap으로 표시합니다.', sdkErr);
          mapBackendRef.current = 'leaflet';
          const lm = await mountOpenStreetMap(container, arrowsRef.current, tradePinsRef.current, memberPinsRef.current);
          mapInstanceRef.current = lm.map as unknown;
          updateArrowsRef.current = null;
          window.setTimeout(() => lm.restoreMatchEndpointPopup(), 100);
          return;
        }

        const win = window as unknown as { naver?: { maps?: Record<string, unknown> } };
        const maps = win.naver?.maps as Record<string, unknown> | undefined;
        if (!maps || typeof (maps as { LatLng?: unknown }).LatLng !== 'function' || typeof (maps as { Map?: unknown }).Map !== 'function') {
          mapDebug('naver.maps API 불완전', { hasMaps: Boolean(maps) });
          console.warn('[RealtimeMonitoringMap] naver.maps 가 비어 있거나 LatLng 이 없습니다. OpenStreetMap으로 표시합니다.');
          mapBackendRef.current = 'leaflet';
          const lm = await mountOpenStreetMap(container, arrowsRef.current, tradePinsRef.current, memberPinsRef.current);
          mapInstanceRef.current = lm.map as unknown;
          updateArrowsRef.current = null;
          window.setTimeout(() => lm.restoreMatchEndpointPopup(), 100);
          return;
        }

        mapBackendRef.current = 'naver';
        mapDebug('네이버 Map 생성 직전', { containerTag: container.tagName });

        if (document.readyState !== 'complete') {
          await new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });
        }
        const mapsReady = (window as unknown as { naver?: { maps?: Record<string, unknown> } }).naver?.maps;
        if (!mapsReady || typeof (mapsReady as { Map?: unknown }).Map !== 'function') {
          throw new Error('naver.maps.Map 이 아직 사용할 수 없습니다. 스크립트 로드·Client ID·Web 서비스 URL을 확인하세요.');
        }

        const mapsApi = mapsReady as {
          LatLng: new (lat: number, lng: number) => unknown;
          Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
          Marker: new (opts: Record<string, unknown>) => unknown;
          Size: new (w: number, h: number) => unknown;
          Point: new (x: number, y: number) => unknown;
          InfoWindow: new (opts: Record<string, unknown>) => unknown;
          LatLngBounds: new () => { extend: (ll: unknown) => void };
          Event: { addListener: (target: unknown, ev: string, fn: () => void) => void };
          tileLayer?: unknown;
        };

        const gangnamCenter = new mapsApi.LatLng(MONITOR_GANGNAM_CENTER.lat, MONITOR_GANGNAM_CENTER.lng);
         
        console.log('[RealtimeMonitoringMap] new naver.maps.Map 직전', {
          w: container.clientWidth,
          h: container.clientHeight,
          hasMap: typeof mapsApi.Map === 'function',
        });
        const map = new mapsApi.Map(container, {
          center: gangnamCenter,
          zoom: 17,
          zoomControl: true,
        });
        patchMapRelayout(map);
        mapInstanceRef.current = map;
        mapDebug('네이버 Map 생성 완료');
         
        console.log('[RealtimeMonitoringMap] naver.maps.Map 생성 완료');

        const syncMapPixelSize = () => {
          try {
            const w = fillViewport
              ? Math.max(1, window.innerWidth)
              : Math.max(1, container.clientWidth || window.innerWidth);
            const h = fillViewport
              ? Math.max(1, window.innerHeight)
              : Math.max(1, container.clientHeight || window.innerHeight);
            (map as { setSize?: (s: unknown) => void }).setSize?.(new mapsApi.Size(w, h));
            (map as { relayout?: () => void }).relayout?.();
          } catch {
            /* ignore */
          }
        };
        syncMapPixelSize();
        window.requestAnimationFrame(() => syncMapPixelSize());

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            syncMapPixelSize();
          });
          resizeObserver.observe(container);
        }

        const b300 = boundsForCenterMaxSpanKm(
          MONITOR_GANGNAM_CENTER.lat,
          MONITOR_GANGNAM_CENTER.lng,
          MONITOR_DEFAULT_VIEW_MAX_SPAN_KM,
        );
        const bounds300 = new (mapsApi.LatLngBounds as unknown as new (sw: unknown, ne: unknown) => unknown)(
          new mapsApi.LatLng(b300.sw.lat, b300.sw.lng),
          new mapsApi.LatLng(b300.ne.lat, b300.ne.lng),
        );
        try {
          (map as { fitBounds: (b: unknown, o?: Record<string, number>) => void }).fitBounds(bounds300, {
            top: 48,
            right: 48,
            bottom: 48,
            left: 48,
            maxZoom: 19,
          });
        } catch {
          /* ignore */
        }

        const closeAllInfoWindows = () => {
          for (const iw of infoWindowsRef.current) {
            try {
              (iw as { close?: () => void }).close?.();
            } catch {
              /* ignore */
            }
          }
        };

        const matchEndpointIwDebounce = createMatchEndpointCloseDebounce(clearPersistedMatchEndpointPopup);

        mapsApi.Event.addListener(map, 'click', () => {
          closeAllInfoWindows();
          matchEndpointIwDebounce.schedule();
        });

        const wireToggleInfoWindow = (
          marker: unknown,
          iw: { getMap?: () => unknown; open?: (m: unknown, mk: unknown) => void; close?: () => void },
          opts?: { onWillOpen?: () => void },
        ) => {
          mapsApi.Event.addListener(marker, 'click', () => {
            try {
              if (typeof iw.getMap === 'function' && iw.getMap()) {
                iw.close?.();
                return;
              }
            } catch {
              /* ignore */
            }
            closeAllInfoWindows();
            opts?.onWillOpen?.();
            iw.open?.(map, marker);
          });
        };

        const clearPins = () => {
          closeAllInfoWindows();
          infoWindowsRef.current = [];
          for (const m of pinMarkersRef.current) {
            try {
              (m as { setMap: (v: null) => void }).setMap(null);
            } catch {
              /* ignore */
            }
          }
          pinMarkersRef.current = [];
        };

        const addTradePins = (pins: MonitorTradePin[]) => {
          clearPins();
          const Size = mapsApi.Size;
          const Point = mapsApi.Point;
          pins.forEach((tp) => {
            const dim = tradePinMarkerDimensions(tp);
            const wrapPin = document.createElement('div');
            wrapPin.innerHTML = tradePinBadgeHtml(tp);
            const innerPin = wrapPin.firstElementChild as HTMLElement;
            if (!innerPin) return;
            innerPin.style.transformOrigin = 'bottom center';
            badgeScaleRootElsRef.current.push(innerPin);

            const pos = new mapsApi.LatLng(tp.lat, tp.lng);
            const marker = new mapsApi.Marker({
              position: pos,
              map,
              icon: {
                content: innerPin,
                size: new Size(dim.w, dim.h),
                anchor: new Point(dim.w / 2, dim.h),
              },
              zIndex: 220,
            });
            pinMarkersRef.current.push(marker);

            const html = monitorTradePinPopupLine(tp);

            const info = new mapsApi.InfoWindow({
              content: html,
              borderWidth: 0,
              backgroundColor: 'transparent',
              disableAnchor: true,
              pixelOffset: new Point(0, MONITOR_NAVER_IW_OFFSET_Y),
              ...(monitorTradePinUsesWidePopup(tp) ? { maxWidth: 980 } : {}),
            });
            infoWindowsRef.current.push(info);
            wireToggleInfoWindow(marker, info);
          });
        };

        const clearMatchPolylines = () => {
          for (const pl of matchPolylinesRef.current) {
            try {
              (pl as { setMap: (v: null) => void }).setMap(null);
            } catch {
              /* ignore */
            }
          }
          matchPolylinesRef.current = [];
        };

        const clearMatchEndpoints = () => {
          for (const m of matchEndpointMarkersRef.current) {
            try {
              (m as { setMap: (v: null) => void }).setMap(null);
            } catch {
              /* ignore */
            }
          }
          matchEndpointMarkersRef.current = [];
        };

        const clearMemberMarkers = () => {
          for (const m of memberMarkersRef.current) {
            try {
              (m as { setMap: (v: null) => void }).setMap(null);
            } catch {
              /* ignore */
            }
          }
          memberMarkersRef.current = [];
        };

        const refreshMapLayers = () => {
          if (!mapInstanceRef.current) return;
          // 직전 렌더와 데이터가 완전히 같으면 비용 큰 마커 재생성을 스킵합니다.
          // (부모가 5초 폴링으로 새 props 참조를 줘도 내용이 같으면 깜빡임/렉 없음)
          const snapNow = JSON.stringify({
            m: arrowsRef.current,
            t: tradePinsRef.current,
            p: memberPinsRef.current,
          });
          if (snapNow === lastRenderedSnapRef.current) return;
          lastRenderedSnapRef.current = snapNow;

          badgeScaleRootElsRef.current = [];
          addTradePins(tradePinsRef.current);
          clearMatchPolylines();
          clearMatchEndpoints();
          const Size = mapsApi.Size;
          const Point = mapsApi.Point;
          const list = arrowsRef.current;

          list.forEach((match) => {
            const fromLatLng = new mapsApi.LatLng(match.from.lat, match.from.lng);
            const toLatLng = new mapsApi.LatLng(match.to.lat, match.to.lng);

            const lineColor = MONITOR_SEGMENT_LINE[match.segment];
            const poly = new mapsApi.Polyline({
              map,
              path: [fromLatLng, toLatLng],
              strokeColor: lineColor,
              strokeWeight: 4,
              strokeOpacity: 0.88,
              strokeStyle: 'solid',
              zIndex: 30,
            });
            matchPolylinesRef.current.push(poly);
          });

          const endpointGroups = buildMatchEndpointMarkerGroups(list);
          const endpointIwRestores: { marker: unknown; iw: unknown }[] = [];
          endpointGroups.forEach((g) => {
            const pos = new mapsApi.LatLng(g.lat, g.lng);
            const dim = matchEndpointMarkerDimensions(g.segment, g.role);
            const wrap = document.createElement('div');
            wrap.innerHTML = matchEndpointHtml(g.role, g.accentColor, g.segment);
            const inner = wrap.firstElementChild as HTMLElement;
            if (!inner) return;
            inner.style.transformOrigin = 'bottom center';
            badgeScaleRootElsRef.current.push(inner);
            const mk = new mapsApi.Marker({
              position: pos,
              map,
              icon: {
                content: inner,
                anchor: new Point(dim.w / 2, dim.h),
                size: new Size(dim.w, dim.h),
              },
              zIndex: 300,
            });
            matchEndpointMarkersRef.current.push(mk);

            const info = new mapsApi.InfoWindow({
              content: monitorMatchEndpointPopupLine(g.role, g.matches),
              borderWidth: 0,
              backgroundColor: 'transparent',
              disableAnchor: true,
              pixelOffset: new Point(0, MONITOR_NAVER_IW_OFFSET_Y),
              maxWidth: 1200,
            });
            infoWindowsRef.current.push(info);
            endpointIwRestores.push({ marker: mk, iw: info });
            try {
              mapsApi.Event.addListener(info as object, 'close', () => {
                matchEndpointIwDebounce.schedule();
              });
            } catch {
              /* 일부 네이버 지도 버전 */
            }
            wireToggleInfoWindow(mk, info, {
              onWillOpen: () => {
                matchEndpointIwDebounce.cancel();
                persistMatchEndpointPopup(g.role, matchEndpointCoordKey(g.lat, g.lng));
              },
            });
          });

          const tryRestoreMatchEndpointPopup = () => {
            const st = readPersistedMatchEndpointPopup();
            if (!st) return;
            const idx = endpointGroups.findIndex(
              (g) => g.role === st.role && matchEndpointCoordKey(g.lat, g.lng) === st.coordKey,
            );
            if (idx < 0) return;
            matchEndpointIwDebounce.cancel();
            closeAllInfoWindows();
            const pair = endpointIwRestores[idx];
            if (!pair) return;
            try {
              (pair.iw as { open?: (m: unknown, mk: unknown) => void }).open?.(map, pair.marker);
            } catch {
              /* ignore */
            }
          };
          window.setTimeout(() => tryRestoreMatchEndpointPopup(), 90);

          clearMemberMarkers();
          const pins = memberPinsRef.current;
          pins.forEach((mp) => {
            /** 출발/도착 뱃지와 같은 좌표면 회원 GPS 핀은 생략(중복 제거) */
            if (coordMatchesAnyEndpoint(mp.lat, mp.lng, arrowsRef.current)) return;
            const pos = new mapsApi.LatLng(mp.lat, mp.lng);
            const wrap = document.createElement('div');
            const kind = mp.memberKindLabel;
            const hasActive = memberPinHasActiveMatches(mp, arrowsRef.current);
            const dim = memberMarkerBadgeDimensions(mp, hasActive);
            wrap.innerHTML = memberLocationHtml(mp.name, kind, mp.registrationStatus, {
              online: mp.isOnline === true,
              hasActiveMatches: hasActive,
            });
            const inner = wrap.firstElementChild as HTMLElement;
            if (!inner) return;
            inner.style.transformOrigin = 'bottom center';
            badgeScaleRootElsRef.current.push(inner);
            const mm = new mapsApi.Marker({
              position: pos,
              map,
              icon: {
                content: inner,
                anchor: new Point(dim.w / 2, dim.h),
                size: new Size(dim.w, dim.h),
              },
              zIndex: hasActive ? 300 : 275,
            });
            memberMarkersRef.current.push(mm);

            const infoMem = new mapsApi.InfoWindow({
              content: monitorMemberPopupLine(mp, arrowsRef.current),
              borderWidth: 0,
              backgroundColor: 'transparent',
              disableAnchor: true,
              pixelOffset: new Point(0, MONITOR_NAVER_IW_OFFSET_Y),
            });
            infoWindowsRef.current.push(infoMem);
            wireToggleInfoWindow(mm, infoMem);
          });

          syncBadgePresentation();
        };

        // 마커 가시성은 생성 시점에 이미 setMap(map)으로 연결되어 있어 다시 attach하지 않습니다.
        // (드래그/줌 이벤트마다 모든 마커에 setMap을 재호출하던 동작이 가장 큰 렉 원인이었습니다.)

        let badgeScaleLastRatio = 0;
        const applyBadgeScale = () => {
          try {
            const span = mapViewportMaxSpanKm((map as { getBounds: () => unknown }).getBounds());
            const s = monitorBadgeScaleFromViewportSpanKm(span);
            // 줌 인 1~2픽셀 정도의 미세 차이로 transform을 다시 쓰는 비용을 줄입니다.
            if (Math.abs(s - badgeScaleLastRatio) < 0.01) return;
            badgeScaleLastRatio = s;
            const css = `scale(${s})`;
            badgeScaleRootElsRef.current.forEach((el) => {
              try {
                if (
                  el.matches('[data-ilk-badge-scale="fixed"]') ||
                  el.querySelector('[data-ilk-badge-scale="fixed"]')
                ) {
                  return;
                }
                el.style.transform = css;
              } catch {
                /* ignore */
              }
            });
          } catch {
            /* ignore */
          }
        };

        // bounds_changed 가 드래그·줌 동안 초당 수십 회 발생하므로 RAF 1프레임당 한 번만 처리합니다.
        let cameraRafId = 0;
        const scheduleCameraSync = () => {
          if (cameraRafId) return;
          cameraRafId = window.requestAnimationFrame(() => {
            cameraRafId = 0;
            applyBadgeScale();
          });
        };

        const syncBadgePresentation = () => {
          applyBadgeScale();
        };

        // 줌 변경만이 뱃지 scale에 영향을 주므로 zoom_changed 한 가지만 구독합니다.
        // (bounds_changed, dragend는 scale에 영향을 주지 않으면서 빈도만 매우 높아 제거)
        mapsApi.Event.addListener(map, 'zoom_changed', scheduleCameraSync);

        updateArrowsRef.current = refreshMapLayers;

        refreshMapLayers();

        requestAnimationFrame(() => {
          try {
            (map as { relayout?: () => void }).relayout?.();
          } catch {
            /* ignore */
          }
        });
        [100, 400, 800].forEach((delay) => {
          setTimeout(() => {
            try {
              (mapInstanceRef.current as { relayout?: () => void } | null)?.relayout?.();
            } catch {
              /* ignore */
            }
          }, delay);
        });
      } catch (err: unknown) {
        console.error('[RealtimeMonitoringMap] error:', err);
        mapDebug('init 예외', err);
        if (isMounted) setError(`지도 오류: ${err instanceof Error ? err.message : '알 수 없는 오류'}`);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void init();

    return () => {
      isMounted = false;
      try {
        resizeObserver?.disconnect();
      } catch {
        /* ignore */
      }
      resizeObserver = null;
      updateArrowsRef.current = null;
      if (mapBackendRef.current === 'leaflet') {
        try {
          (mapInstanceRef.current as import('leaflet').Map | null)?.remove?.();
        } catch {
          /* ignore */
        }
        mapInstanceRef.current = null;
        mapBackendRef.current = 'naver';
        return;
      }
      for (const m of matchEndpointMarkersRef.current) {
        try {
          (m as { setMap: (v: null) => void }).setMap(null);
        } catch {
          /* ignore */
        }
      }
      matchEndpointMarkersRef.current = [];
      for (const m of memberMarkersRef.current) {
        try {
          (m as { setMap: (v: null) => void }).setMap(null);
        } catch {
          /* ignore */
        }
      }
      memberMarkersRef.current = [];
      for (const m of pinMarkersRef.current) {
        try {
          (m as { setMap: (v: null) => void }).setMap(null);
        } catch {
          /* ignore */
        }
      }
      pinMarkersRef.current = [];
      for (const pl of matchPolylinesRef.current) {
        try {
          (pl as { setMap: (v: null) => void }).setMap(null);
        } catch {
          /* ignore */
        }
      }
      matchPolylinesRef.current = [];
      for (const iw of infoWindowsRef.current) {
        try {
          (iw as { close?: () => void }).close?.();
        } catch {
          /* ignore */
        }
      }
      infoWindowsRef.current = [];
      if (mapInstanceRef.current) {
        try {
          (mapInstanceRef.current as { destroy?: () => void }).destroy?.();
        } catch {
          /* ignore */
        }
        mapInstanceRef.current = null;
      }
    };
  }, naverClientAvailable ? [] : [dataSnap]); // 네이버: 마운트 1회·레이어만 갱신 / OSM: data 변경 시 지도 재생성

  /** 데이터만 갱신 — 내용이 같으면 스킵(5초 무음 갱신 시 팝업·마커 깜빡임 방지) */
  useEffect(() => {
    if (!updateArrowsRef.current) return;
    updateArrowsRef.current();
  }, [dataSnap]);

  const stopWheel = (e: React.WheelEvent) => e.stopPropagation();

  const showOverlay = loading || dataLoading;
  const hasNoMapData = !showOverlay && !error && !dataError && matchArrows.length === 0 && tradePins.length === 0 && memberPins.length === 0;
  const overlayMsg = dataLoading
    ? '매칭·거래 데이터 동기화…'
    : hasNaverMapClientConfigured()
      ? '네이버 지도 로딩…'
      : 'OpenStreetMap 지도 준비 중…';

  const rootClass =
    fillViewport && frameless
      ? `absolute inset-0 z-0 min-h-0 w-full overflow-hidden rounded-none border-0 bg-transparent shadow-none ${className}`
      : `relative w-full overflow-hidden flex flex-col ${
          frameless
            ? 'flex-1 min-h-[min(48vh,420px)] h-full max-h-full rounded-none border-0 bg-transparent shadow-none'
            : 'h-full rounded-2xl border border-white/10 bg-slate-900/50 shadow-lg'
        } ${className}`;

  return (
    <div data-map-area="true" onWheel={stopWheel} className={rootClass.trim()}>
      {!frameless && (
        <div className="absolute top-0 left-0 right-0 z-10 px-4 py-2 bg-gradient-to-b from-black/80 to-transparent flex items-center gap-2 pointer-events-none">
          <div className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center">
            <MapPin size={12} className="text-cyan-400" />
          </div>
          <span className="text-[10px] font-bold text-white/90">실시간 관제</span>
        </div>
      )}

      <div
        id={fillViewport ? 'monitor-map-popout-canvas' : undefined}
        ref={mapRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100%',
          height: '100%',
          minHeight: fillViewport ? 0 : 300,
          background: '#1e293b',
          pointerEvents: 'auto',
        }}
        className="transition-opacity duration-300 opacity-100"
      />

      {showOverlay && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-sm z-20 pointer-events-auto">
          <div className="relative">
            <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-500 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 size={18} className="text-cyan-400 animate-pulse" />
            </div>
          </div>
          <span className="text-[10px] font-bold text-cyan-400/60 mt-4 tracking-widest uppercase">{overlayMsg}</span>
        </div>
      )}

      {(error || dataError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 z-30 p-6 text-center">
          <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center mb-3 border border-rose-500/20">
            <AlertCircle size={20} className="text-rose-500" />
          </div>
          <span className="text-xs font-bold text-white/80 whitespace-pre-line">{error || dataError}</span>
        </div>
      )}

      {hasNoMapData && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="rounded-xl border border-white/20 bg-slate-950/80 px-4 py-2.5 text-center shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-sm">
            <p className="text-xs font-bold text-white/90">표시할 실시간 관제 데이터가 없습니다.</p>
            <p className="mt-0.5 text-[11px] text-white/60">출발지 · 도착지 · 내위치 · 상점위치 데이터가 수신되면 자동 표시됩니다.</p>
          </div>
        </div>
      )}

    </div>
  );
};

export default RealtimeMonitoringMap;
