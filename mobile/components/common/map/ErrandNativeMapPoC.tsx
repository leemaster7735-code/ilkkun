/**
 * Phase 3 PoC — APK Native Map (OSMDroid) + Web Naver JS SDK 폴백.
 *
 * AI 제안 전면 지도에서 Native 레이어를 쓰고, 실패 시 Naver JS SDK로 즉시 Fallback.
 */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../constants/mapUi';
import ErrandProgressMultiRouteMap, {
  type ErrandProgressMapRoute,
} from './ErrandProgressMultiRouteMap';
import MatchRouteMap, { type MatchRouteMapLatLng } from './MatchRouteMap';
import { useNativeErrandMapSlot } from '../../../hooks/useNativeErrandMapSlot';
import { isNativeErrandMapPoCAvailable } from '../../../services/map/nativeErrandMapBridge';
import {
  resolveNativeErrandMapLegs,
  resolveNativeErrandMapSingleLeg,
} from '../../../services/map/resolveNativeErrandMapLegs';
import type { NativeErrandMapLeg } from '../../../services/map/nativeErrandMapBridge';

export type ErrandNativeMapPoCProps = {
  routes?: ReadonlyArray<ErrandProgressMapRoute>;
  singleRoute?: {
    departureLine?: string;
    destinationLine?: string;
    departureCoords?: MatchRouteMapLatLng | null;
    destinationCoords?: MatchRouteMapLatLng | null;
    uiRouteCoordinates?: unknown;
  };
  height?: string;
  className?: string;
  embedded?: boolean;
  mapInteractive?: boolean;
  enableUserGps?: boolean;
  lazyLoad?: boolean;
  distanceLabel?: string | null;
  /** true — 전면 AI 상세 등 풀스크린 Native Map */
  fullScreenNative?: boolean;
};

const NATIVE_LEG_TIMEOUT_MS = 5_000;

const ErrandNativeMapPoCInner: React.FC<ErrandNativeMapPoCProps> = ({
  routes = [],
  singleRoute,
  height = ILKKUN_MAP_SLOT_HEIGHT,
  className = '',
  embedded = true,
  mapInteractive = false,
  enableUserGps = false,
  lazyLoad = false,
  distanceLabel = null,
  fullScreenNative = false,
}) => {
  const slotRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const mapId = useMemo(
    () => `errand-native-map-${reactId.replace(/:/g, '')}`,
    [reactId],
  );
  const [legs, setLegs] = useState<NativeErrandMapLeg[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [webFallback, setWebFallback] = useState(false);

  const preferNative = isNativeErrandMapPoCAvailable() && fullScreenNative && !webFallback;
  const nativeInteractive = preferNative && mapInteractive;

  const routeKey = useMemo(() => {
    if (routes.length > 0) {
      return routes.map((r) => `${r.id}:${r.departureLine}:${r.destinationLine}`).join('|');
    }
    if (singleRoute) {
      return `${singleRoute.departureLine}|${singleRoute.destinationLine}|${singleRoute.departureCoords?.lat}|${singleRoute.destinationCoords?.lat}`;
    }
    return '';
  }, [routes, singleRoute]);

  const triggerWebFallback = useCallback(() => {
    setWebFallback(true);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!preferNative) return;
    let cancelled = false;
    setLoading(true);
    setLegs(null);

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) triggerWebFallback();
    }, NATIVE_LEG_TIMEOUT_MS);

    void (async () => {
      try {
        let resolved: NativeErrandMapLeg[] = [];
        if (routes.length > 0) {
          resolved = await resolveNativeErrandMapLegs(routes);
        } else if (singleRoute) {
          const leg = await resolveNativeErrandMapSingleLeg(singleRoute);
          if (leg) resolved = [leg];
        }
        if (cancelled) return;
        if (resolved.length === 0) {
          triggerWebFallback();
        } else {
          setLegs(resolved);
          setLoading(false);
          window.clearTimeout(timeoutId);
        }
      } catch {
        if (!cancelled) triggerWebFallback();
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [preferNative, routeKey, routes, singleRoute, triggerWebFallback]);

  const { nativeActive } = useNativeErrandMapSlot({
    mapId,
    active: preferNative && !!legs?.length && !loading,
    interactive: nativeInteractive,
    underlay: preferNative,
    legs,
    slotRef,
    onNativeFailed: triggerWebFallback,
  });

  const renderWebMap = () => {
    if (routes.length > 0) {
      return (
        <ErrandProgressMultiRouteMap
          routes={routes}
          height={height}
          className={className}
          embedded={embedded}
          mapInteractive={mapInteractive}
          enableUserGps={enableUserGps}
          lazyLoad={lazyLoad}
          distanceLabel={distanceLabel}
        />
      );
    }
    if (singleRoute) {
      return (
        <MatchRouteMap
          fallbackOriginAddress={singleRoute.departureLine}
          workplaceAddress={singleRoute.destinationLine || singleRoute.departureLine || '서울'}
          departureCoords={singleRoute.departureCoords}
          destinationCoords={singleRoute.destinationCoords}
          uiRouteCoordinates={singleRoute.uiRouteCoordinates}
          height={height}
          className={className}
          enableUserGps={enableUserGps}
        />
      );
    }
    return null;
  };

  if (!preferNative) {
    return renderWebMap();
  }

  if (webFallback) {
    return renderWebMap();
  }

  return (
    <div
      className={`ilkkun-native-map-host relative overflow-hidden bg-[#020617] ${className}`}
      style={{ height, minHeight: height === '100%' ? '100%' : undefined }}
      data-native-map-poc="1"
    >
      <div
        ref={slotRef}
        className="ilkkun-native-map-slot absolute inset-0 z-0 bg-transparent"
        style={{ background: 'transparent', pointerEvents: 'none' }}
        aria-hidden
      />

      {loading ? (
        <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center bg-slate-950/40">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-400/80" aria-hidden />
        </div>
      ) : null}

      {!loading && !nativeActive ? (
        <div className="absolute inset-0 z-[1] flex flex-col items-center justify-center gap-2 bg-slate-950/85 px-4 text-center">
          <AlertCircle className="h-7 w-7 text-amber-400/90" aria-hidden />
          <p className="text-[12px] font-semibold text-white/75">Native 지도 연결 중…</p>
        </div>
      ) : null}

      {nativeActive && !loading ? (
        <div
          className="pointer-events-none absolute bottom-2 left-2 z-[2] rounded-md border border-white/10 bg-black/45 px-2 py-0.5 text-[9px] font-bold tracking-wide text-white/60"
          aria-hidden
        >
          Native Map
        </div>
      ) : null}
    </div>
  );
};

const ErrandNativeMapPoC = React.memo(ErrandNativeMapPoCInner);
ErrandNativeMapPoC.displayName = 'ErrandNativeMapPoC';
export default ErrandNativeMapPoC;
