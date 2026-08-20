/**
 * 물류 상세 지도 — Presentation only.
 * 서버 JSON 의 `uiRouteCoordinates`(TMAP/OSRM polyline) 를 그라데이션 실선으로 그리고,
 * 출발↔도착 공중거리는 은은한 점선으로 겹친다. 클라이언트 길찾기 호출 없음.
 *
 * 심부름은 GPS HUD 등이 붙은 `ErrandStraightLineMap` 을 쓰고,
 * 맛대맛 배달 등 메뉴 전용 화면은 이 컴포넌트만 import 한다(메뉴 격리).
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../constants/mapUi';
import {
  ensureNaverMapsReady,
  formatMapUserError,
  ILKKUN_MAP_BUILD_TAG,
  initStraightLineTwoPointMap,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  waitForMapContainerSize,
  type StraightLineTwoPointHandle,
} from '../../../services/map/mapService';
import { parseUiRouteCoordinates, uiRouteFingerprint } from '../../../services/map/logisticsDualRoute';
import { useInteractiveMapScrollIsolation } from './useInteractiveMapScrollIsolation';

export type LogisticsDualRouteMapLatLng = { lat: number; lng: number };

export type LogisticsDualRouteMapProps = {
  origin: LogisticsDualRouteMapLatLng;
  destination: LogisticsDualRouteMapLatLng;
  originLabel?: string;
  destinationLabel?: string;
  uiRouteCoordinates?: unknown;
  height?: string;
  className?: string;
  mapInteractive?: boolean;
  accent?: 'personal' | 'corporate';
};

function isValid(c: LogisticsDualRouteMapLatLng | null | undefined): c is LogisticsDualRouteMapLatLng {
  if (!c) return false;
  const lat = Number(c.lat);
  const lng = Number(c.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

const LogisticsDualRouteMapInner: React.FC<LogisticsDualRouteMapProps> = ({
  origin,
  destination,
  originLabel = '출발지',
  destinationLabel = '도착지',
  uiRouteCoordinates,
  height = ILKKUN_MAP_SLOT_HEIGHT,
  className = '',
  mapInteractive = true,
  accent = 'personal',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<StraightLineTwoPointHandle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const road = useMemo(() => parseUiRouteCoordinates(uiRouteCoordinates), [uiRouteCoordinates]);
  const routeKey = `${origin.lat},${origin.lng}|${destination.lat},${destination.lng}|${uiRouteFingerprint(road)}`;

  useInteractiveMapScrollIsolation(hostRef, mapInteractive);

  useLayoutEffect(() => {
    const el = mapRef.current;
    const host = hostRef.current;
    if (!el) return;
    el.style.setProperty('height', height, 'important');
    el.style.setProperty('min-height', height, 'important');
    if (host) {
      host.style.setProperty('height', height, 'important');
      host.style.setProperty('min-height', height, 'important');
    }
  }, [height]);

  useEffect(() => {
    if (!isValid(origin) || !isValid(destination)) {
      setError('출발지·도착지 좌표가 없습니다.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    const el = mapRef.current;
    if (!el) return;
    handleRef.current?.dispose?.();
    handleRef.current = null;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        await ensureNaverMapsReady();
        if (cancelled) return;
        await waitForMapContainerSize(el, {
          minHeight: 8,
          timeoutMs: 12000,
          fallbackHeightPx: 350,
          hostElement: hostRef.current,
        });
        if (cancelled || !el.isConnected) return;
        const h = initStraightLineTwoPointMap(el, origin, destination, {
          originAddress: originLabel,
          destinationAddress: destinationLabel,
          registrantAccent: accent,
          uiRouteCoordinates: road,
          routeDrawMode: 'navi',
        });
        if (cancelled) {
          h?.dispose?.();
          return;
        }
        if (!h) {
          setError(formatMapUserError(new Error('지도를 만들지 못했습니다.')));
          setLoading(false);
          return;
        }
        handleRef.current = h;
        scheduleNaverMapContainerRelayoutOnMapIdle(h.map as { relayout?: () => void });
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(formatMapUserError(err));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      handleRef.current?.dispose?.();
      handleRef.current = null;
    };
  }, [routeKey, originLabel, destinationLabel, accent, origin.lat, origin.lng, destination.lat, destination.lng, road]);

  if (!isValid(origin) || !isValid(destination)) {
    return (
      <div className={`flex min-h-[220px] items-center justify-center bg-[#0a0e14] text-[11px] text-white/40 ${className}`}>
        출발·도착 좌표가 있으면 경로가 표시됩니다.
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`ilkkun-map-host relative w-full overflow-hidden bg-[#0c1018] ${mapInteractive ? 'ilkkun-map-interactive' : ''} ${className}`.trim()}
      style={mapInteractive ? { touchAction: 'none' } : undefined}
    >
      <div
        ref={mapRef}
        className={`map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui relative w-full bg-[#1a1a2e] ${
          !loading && !error ? 'ilkkun-map-slot-visible' : ''
        }`.trim()}
      />
      {loading && !error ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0c1018]/90">
          <Loader2 size={18} className="animate-spin text-cyan-300" />
          <span className="mt-2 text-[10px] font-bold text-cyan-100/80">지도 불러오는 중…</span>
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/92 p-4 text-center">
          <AlertCircle size={20} className="mb-2 text-rose-500" />
          <span className="text-[11px] font-semibold text-white/90">{error}</span>
          <p className="mt-2 font-mono text-[9px] text-white/25">{ILKKUN_MAP_BUILD_TAG}</p>
        </div>
      ) : null}
    </div>
  );
};

function coordsEqual(a: LogisticsDualRouteMapLatLng, b: LogisticsDualRouteMapLatLng): boolean {
  return Number(a.lat) === Number(b.lat) && Number(a.lng) === Number(b.lng);
}

function propsEqual(
  prev: Readonly<LogisticsDualRouteMapProps>,
  next: Readonly<LogisticsDualRouteMapProps>,
): boolean {
  if (!coordsEqual(prev.origin, next.origin) || !coordsEqual(prev.destination, next.destination)) return false;
  if (prev.originLabel !== next.originLabel || prev.destinationLabel !== next.destinationLabel) return false;
  if (prev.height !== next.height || prev.className !== next.className) return false;
  if (!!prev.mapInteractive !== !!next.mapInteractive || prev.accent !== next.accent) return false;
  if (
    uiRouteFingerprint(parseUiRouteCoordinates(prev.uiRouteCoordinates)) !==
    uiRouteFingerprint(parseUiRouteCoordinates(next.uiRouteCoordinates))
  ) {
    return false;
  }
  return true;
}

const LogisticsDualRouteMap = React.memo(LogisticsDualRouteMapInner, propsEqual);
LogisticsDualRouteMap.displayName = 'LogisticsDualRouteMap';
export default LogisticsDualRouteMap;
