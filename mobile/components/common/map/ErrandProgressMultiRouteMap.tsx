/**
 * 심부름진행 — 진행 건 N개 출발/도착을 페어 색상으로 한 지도에 표시 + 실시간 내위치.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, Loader2, Navigation } from 'lucide-react';
import {
  ILKKUN_MAP_SLOT_HEIGHT,
  MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS,
  MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS,
} from '../../../constants/mapUi';
import {
  ensureNaverMapsReady,
  formatMapUserError,
  getCoordsFromAddressOrFallback,
  ILKKUN_MAP_BUILD_TAG,
  initStraightLineMultiRouteMap,
  initStraightLineTwoPointMap,
  normalizeAddressForGeocode,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  waitForMapContainerSize,
  ERRAND_PROGRESS_ROUTE_PAIR_COLORS,
  type StraightLineTwoPointHandle,
  type StraightLineMultiRouteLeg,
} from '../../../services/map/mapService';
import MapLazyLoadPreview from './MapLazyLoadPreview';
import { useInteractiveMapScrollIsolation } from './useInteractiveMapScrollIsolation';
import {
  getErrandDepartureLatLng,
  getErrandDestinationLatLng,
} from '../../../services/errand/errandAiGeo';
import { errandJobHasMapGeometry } from '../../../services/errand/errandAiMapRoutes';
import { resolveErrandMapEnableUserGps } from '../../../services/errand/errandAiMapGpsGate';
import { useErrandAiStaticUserCoords } from '../../../hooks/useErrandAiStaticUserCoords';
import { nativeErrandMapForceResetPresentation } from '../../../services/map/nativeErrandMapBridge';
import { parseUiRouteCoordinates, uiRouteFingerprint } from '../../../services/map/logisticsDualRoute';
import {
  getErrandLiveRoute,
  subscribeErrandLiveRoute,
} from '../../../services/errand/errandLiveRouteStore';
import { getErrandMapRouteListingId } from '../../../services/errand/errandOriginListingId';

export type ErrandProgressMapRoute = {
  id: string;
  departureLine: string;
  destinationLine: string;
  /** 원글·MH 에 좌표가 있으면 geocode 생략 */
  job?: Record<string, unknown> | null;
};

export type ErrandProgressMultiRouteMapProps = {
  routes: ReadonlyArray<ErrandProgressMapRoute>;
  height?: string;
  className?: string;
  embedded?: boolean;
  /** true — 핀치·드래그 지도 조작(전면 AI 상세 등) */
  mapInteractive?: boolean;
  enableUserGps?: boolean;
  registrantAccent?: 'personal' | 'corporate';
  /** true — 「지도 보기」 클릭 전 SDK 미로드 */
  lazyLoad?: boolean;
  /** lazyLoad 프리뷰 직선거리 라벨 */
  distanceLabel?: string | null;
};

function progressLiveListingId(route: ErrandProgressMapRoute): string {
  return getErrandMapRouteListingId(route.job || null) || String(route.id || '').trim();
}

async function resolveRouteLeg(
  route: ErrandProgressMapRoute,
  index: number,
): Promise<StraightLineMultiRouteLeg | null> {
  const depLine =
    normalizeAddressForGeocode(route.departureLine) ||
    (route.job && getErrandDepartureLatLng(route.job) ? '출발지' : '');
  const destLine =
    normalizeAddressForGeocode(route.destinationLine) ||
    (route.job && getErrandDestinationLatLng(route.job) ? '도착지' : '');
  if (!depLine || !destLine) return null;

  const fromStored = route.job ? getErrandDepartureLatLng(route.job) : null;
  const toStored = route.job ? getErrandDestinationLatLng(route.job) : null;

  let from = fromStored;
  let to = toStored;
  if (!from || !to) {
    const [a, b] = await Promise.all([
      from ? Promise.resolve({ coords: from }) : getCoordsFromAddressOrFallback(depLine),
      to ? Promise.resolve({ coords: to }) : getCoordsFromAddressOrFallback(destLine),
    ]);
    from = a.coords;
    to = b.coords;
  }
  if (!from || !to) return null;

  return {
    id: route.id,
    from,
    to,
    originAddress: route.departureLine.trim(),
    destinationAddress: route.destinationLine.trim(),
    pairColor: ERRAND_PROGRESS_ROUTE_PAIR_COLORS[index % ERRAND_PROGRESS_ROUTE_PAIR_COLORS.length],
    uiRouteCoordinates: parseUiRouteCoordinates(
      getErrandLiveRoute(progressLiveListingId(route))?.coordinates ?? route.job?.uiRouteCoordinates,
    ),
  };
}

function errandProgressRouteHasGeometry(r: ErrandProgressMapRoute): boolean {
  return (
    errandJobHasMapGeometry(r.job) ||
    (!!normalizeAddressForGeocode(r.departureLine) &&
      !!normalizeAddressForGeocode(r.destinationLine))
  );
}

const ErrandProgressMultiRouteMapInner: React.FC<ErrandProgressMultiRouteMapProps> = ({
  routes,
  height = ILKKUN_MAP_SLOT_HEIGHT,
  className = '',
  embedded = true,
  mapInteractive = false,
  enableUserGps: enableUserGpsProp = false,
  registrantAccent = 'personal',
  lazyLoad = false,
  distanceLabel = null,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<StraightLineTwoPointHandle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsHudOn, setGpsHudOn] = useState(false);
  const [dynamicActive, setDynamicActive] = useState(!lazyLoad);
  const liveRouteVersion = useSyncExternalStore(
    subscribeErrandLiveRoute,
    () =>
      routes
        .map((r) => {
          const lid = progressLiveListingId(r);
          return `${lid}:${getErrandLiveRoute(lid)?.atMs || 0}`;
        })
        .join('|'),
    () => '',
  );

  const routeKey = useMemo(
    () =>
      routes
        .map((r) => {
          const lid = progressLiveListingId(r);
          return `${r.id}\u0001${normalizeAddressForGeocode(r.departureLine)}\u0001${normalizeAddressForGeocode(r.destinationLine)}\u0001${uiRouteFingerprint(parseUiRouteCoordinates(getErrandLiveRoute(lid)?.coordinates ?? r.job?.uiRouteCoordinates))}`;
        })
        .join('\u0002') + `\u0002${liveRouteVersion}`,
    [routes, liveRouteVersion],
  );

  /** AI ON → Native FGS 만 사용 (WebView GPS watch OFF) */
  const enableUserGps = resolveErrandMapEnableUserGps(enableUserGpsProp);
  const aiCachedUser = useErrandAiStaticUserCoords(enableUserGps, routeKey);
  const aiCachedUserRef = useRef(aiCachedUser);
  aiCachedUserRef.current = aiCachedUser;
  /** 좌표 객체/미세 이동으로 지도를 dispose·재생성하지 않음 — 핀 유무만 */
  const hasStaticUser = !enableUserGps && !!aiCachedUser;

  /** Native Map underlay/터치 가로채기 잔류 방지 — 심부름상세 지도 드래그 복구 */
  useEffect(() => {
    void nativeErrandMapForceResetPresentation();
  }, []);

  useInteractiveMapScrollIsolation(hostRef, mapInteractive && dynamicActive);

  const fullBleed = height === '100%';
  const scrollEmbed = embedded && !mapInteractive;

  useLayoutEffect(() => {
    const host = hostRef.current;
    const el = mapRef.current;
    if (!el) return;
    el.style.width = '100%';
    el.style.boxSizing = 'border-box';
    if (fullBleed) {
      if (host) {
        host.style.position = 'absolute';
        host.style.inset = '0';
        host.style.width = '100%';
        host.style.height = '100%';
        host.style.minHeight = '100%';
      }
      el.style.position = 'absolute';
      el.style.inset = '0';
      el.style.height = '100%';
      el.style.minHeight = '100%';
    } else {
      if (host) {
        host.style.position = '';
        host.style.inset = '';
      }
      el.style.position = 'relative';
      el.style.inset = '';
      el.style.setProperty('height', height, 'important');
      el.style.setProperty('min-height', height, 'important');
      if (host) {
        host.style.setProperty('min-height', height, 'important');
        host.style.setProperty('height', height, 'important');
      }
    }
  }, [height, fullBleed]);

  const gpsHudCbRef = useRef<(active: boolean) => void>(() => {});
  gpsHudCbRef.current = (active: boolean) => setGpsHudOn(!!active);

  const handleExpandMap = useCallback(() => setDynamicActive(true), []);

  useEffect(() => {
    if (lazyLoad && !dynamicActive) {
      handleRef.current?.dispose?.();
      handleRef.current = null;
      return;
    }

    let cancelled = false;
    const el = mapRef.current;
    if (!el) return;

    handleRef.current?.dispose?.();
    handleRef.current = null;
    setError(null);

    const valid = routes.filter(errandProgressRouteHasGeometry);
    if (!valid.length) {
      setLoading(false);
      return;
    }

    (async () => {
      setLoading(true);
      try {
        await ensureNaverMapsReady();
        if (cancelled) return;

        const legsRaw = await Promise.all(valid.map((r, i) => resolveRouteLeg(r, i)));
        const legs = legsRaw.filter(Boolean) as StraightLineMultiRouteLeg[];
        if (cancelled) return;
        if (!legs.length) {
          setError(formatMapUserError(new Error('출발·도착 좌표를 확인하지 못했습니다.')));
          setLoading(false);
          return;
        }

        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const host = hostRef.current;
        const fallbackPx =
          height !== '100%'
            ? Number.parseInt(String(height).replace(/px|\s/g, ''), 10) ||
              Number.parseInt(String(ILKKUN_MAP_SLOT_HEIGHT).replace(/px|\s/g, ''), 10) ||
              350
            : Math.max(
                350,
                typeof window !== 'undefined'
                  ? Math.round(window.innerHeight * 0.72)
                  : 700,
              );
        await waitForMapContainerSize(el, {
          minHeight: 8,
          timeoutMs: 12000,
          fallbackHeightPx: fallbackPx,
          hostElement: host,
        });
        if (cancelled || !el.isConnected) return;

        const gpsOpts = {
          enableUserGps,
          staticUserCoords: !enableUserGps ? aiCachedUserRef.current : null,
          registrantAccent,
          onUserGpsActiveChange: (active: boolean) => gpsHudCbRef.current(!!active),
        };

        /** 심부름은 1건이어도 페어 동일색·글자색 구분(출발/도착) 다중 경로 렌더러 사용 */
        const h = initStraightLineMultiRouteMap(el, legs, gpsOpts);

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
        setError(null);
      } catch (err) {
        if (!cancelled) {
          console.error('[ErrandProgressMultiRouteMap]', err);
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
    /** routeKey 직렬화. GPS 좌표 객체는 의존에서 제외(재생성=화면 떨림). */
  }, [routeKey, height, registrantAccent, enableUserGps, hasStaticUser, lazyLoad, dynamicActive]);

  useEffect(() => {
    if (!lazyLoad) setDynamicActive(true);
  }, [lazyLoad]);

  useEffect(() => {
    let t: number | null = null;
    const run = () => {
      const map = handleRef.current?.map as { relayout?: () => void } | undefined;
      if (map) scheduleNaverMapContainerRelayoutOnMapIdle(map);
    };
    const debouncedResize = () => {
      if (t != null) window.clearTimeout(t);
      t = window.setTimeout(() => {
        t = null;
        run();
      }, MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS);
    };
    const onOrientation = () => {
      if (t != null) window.clearTimeout(t);
      t = window.setTimeout(() => {
        t = null;
        run();
      }, MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS);
    };
    window.addEventListener('resize', debouncedResize, { passive: true });
    window.addEventListener('orientationchange', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('resize', debouncedResize);
      window.removeEventListener('orientationchange', onOrientation);
      if (t != null) window.clearTimeout(t);
    };
  }, []);

  const showMap = routes.some(errandProgressRouteHasGeometry);

  const shellRound = embedded ? 'rounded-none overflow-hidden border-0' : 'rounded-[0.95rem]';
  const shellRing = embedded ? '' : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]';
  const embeddedEmptyMinH = embedded ? 'min-h-[350px]' : 'min-h-[14rem]';

  if (!showMap) {
    return (
      <div
        className={`flex ${embeddedEmptyMinH} w-full flex-col items-center justify-center bg-[#0a0e14] px-3 py-8 text-center ${shellRound} ${embedded ? 'border-0' : 'border border-white/[0.08]'} ${className}`.trim()}
      >
        <p className="text-[10px] font-medium leading-relaxed text-white/35">
          출발지·도착지 주소를 모두 입력하면 지도에 연결선과 위치가 표시됩니다.
        </p>
      </div>
    );
  }

  const previewRoute = routes.find(errandProgressRouteHasGeometry);
  if (lazyLoad && !dynamicActive) {
    return (
      <MapLazyLoadPreview
        height={height}
        className={className}
        embedded={embedded}
        departureLine={previewRoute?.departureLine?.trim()}
        destinationLine={previewRoute?.destinationLine?.trim()}
        distanceLabel={distanceLabel}
        routeCount={routes.filter(errandProgressRouteHasGeometry).length}
        onExpand={handleExpandMap}
      />
    );
  }

  const legend =
    routes.length > 1 ? (
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-[6] flex flex-wrap gap-1.5">
        {routes.map((r, i) => {
          const color = ERRAND_PROGRESS_ROUTE_PAIR_COLORS[i % ERRAND_PROGRESS_ROUTE_PAIR_COLORS.length];
          return (
            <span
              key={r.id || i}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-black text-white/95 shadow-[0_2px_8px_rgba(0,0,0,.45)]"
              style={{ borderColor: color, background: 'rgba(2,6,23,0.88)' }}
            >
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
              {i + 1}번 건
            </span>
          );
        })}
      </div>
    ) : null;

  return (
    <div
      ref={hostRef}
      className={`ilkkun-map-host relative w-full shrink-0 overflow-hidden bg-[#0c1018] ${fullBleed ? 'absolute inset-0 h-full min-h-full' : ''} ${scrollEmbed ? 'ilkkun-map-embed-in-scroll' : ''} ${mapInteractive ? 'ilkkun-map-interactive' : ''} ${shellRound} ${shellRing} ${className}`.trim()}
      style={mapInteractive ? { touchAction: 'none' } : undefined}
    >
      <div
        ref={mapRef}
        className={`map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui relative w-full bg-[#1a1a2e] ${
          !loading && !error ? 'ilkkun-map-slot-visible' : ''
        }`.trim()}
      />

      {loading && !error && (
        <div
          className={`absolute inset-0 z-20 flex flex-col items-center justify-center ${
            embedded ? 'bg-[#0c1018]/93' : 'bg-[#0c1018]/88 backdrop-blur-[1px]'
          }`}
        >
          <div className="relative">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-amber-500/15 border-t-amber-500/70" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 size={16} className="animate-pulse text-amber-400/90" />
            </div>
          </div>
          <span className="mt-3 text-[10px] font-bold tracking-wide text-amber-200/75">지도 불러오는 중…</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/92 p-4 text-center">
          <AlertCircle size={20} className="mb-2 text-rose-500" />
          <span className="whitespace-pre-line text-[11px] font-semibold text-white/90">{error}</span>
          <p className="mt-2 font-mono text-[9px] text-white/25">{ILKKUN_MAP_BUILD_TAG}</p>
        </div>
      )}

      {enableUserGps ? (
        <div
          className={`pointer-events-none absolute left-2 top-2 z-[6] flex items-center gap-1 rounded-lg px-2 py-1 shadow-[0_4px_16px_rgba(0,0,0,.55)] transition-opacity duration-300 ${
            registrantAccent === 'corporate'
              ? 'border-2 border-violet-400 bg-violet-950/90'
              : 'border-2 border-amber-400 bg-amber-950/90'
          } ${gpsHudOn ? 'opacity-100' : 'opacity-40'}`}
        >
          <Navigation
            size={11}
            className={`shrink-0 stroke-[2.6] ${registrantAccent === 'corporate' ? 'text-violet-300' : 'text-amber-300'}`}
          />
          <span
            className={`text-[10px] font-black tracking-tight ${registrantAccent === 'corporate' ? 'text-violet-100' : 'text-amber-100'}`}
          >
            실시간 내 위치
          </span>
        </div>
      ) : null}

      {legend}
    </div>
  );
};

const ErrandProgressMultiRouteMap = React.memo(ErrandProgressMultiRouteMapInner, (prev, next) => {
  if (prev.height !== next.height) return false;
  if (prev.className !== next.className) return false;
  if (prev.embedded !== next.embedded) return false;
  if (!!prev.mapInteractive !== !!next.mapInteractive) return false;
  if (!!prev.enableUserGps !== !!next.enableUserGps) return false;
  if (prev.registrantAccent !== next.registrantAccent) return false;
  if (!!prev.lazyLoad !== !!next.lazyLoad) return false;
  if (prev.distanceLabel !== next.distanceLabel) return false;
  const prevKey = prev.routes
    .map(
      (r) =>
        `${r.id}\u0001${normalizeAddressForGeocode(r.departureLine)}\u0001${normalizeAddressForGeocode(r.destinationLine)}\u0001${uiRouteFingerprint(parseUiRouteCoordinates(r.job?.uiRouteCoordinates))}`,
    )
    .join('\u0002');
  const nextKey = next.routes
    .map(
      (r) =>
        `${r.id}\u0001${normalizeAddressForGeocode(r.departureLine)}\u0001${normalizeAddressForGeocode(r.destinationLine)}\u0001${uiRouteFingerprint(parseUiRouteCoordinates(r.job?.uiRouteCoordinates))}`,
    )
    .join('\u0002');
  return prevKey === nextKey;
});
ErrandProgressMultiRouteMap.displayName = 'ErrandProgressMultiRouteMap';
export default ErrandProgressMultiRouteMap;
