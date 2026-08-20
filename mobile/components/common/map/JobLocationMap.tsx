/**
 * ??? ?????????: ???zoom ??useState ?????? ???.
 * 1) naver.maps.Map ?? mount ??useEffect([]) ???? 1??? ???(?? ??? ????? ??????????.
 * 2) map?marker ????????useRef ????, ????? ?????? ???.
 * 3) ??? ???? marker.setPosition + map.panTo(??? setCenter) ??SDK ????API ?????.
 * 4) ?????? div ???????React ? ??? ???(???????). ?????useLayoutEffect ??style ???, ????? relayout ?? scheduleNaverMapContainerRelayoutOnMapIdle(????????????? ????
 * 5) GPU ???: translate3d ??.ilkkun-map-host ????mobile.base.css
 */
import React, { useEffect, useLayoutEffect, useRef, useState, memo, useMemo } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  ensureNaverMapsReady,
  getCoordsFromAddressOrFallback,
  initJobLocationEndpointMap,
  ILKKUN_MAP_BUILD_TAG,
  formatMapUserError,
  ilkkunSkipMapRelayoutForLikelyVirtualKeyboard,
  normalizeAddressForGeocode,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  waitForMapContainerSize,
  type MapBadgeStyle,
  type MapMarkerHandle,
} from '../../../services/map/mapService';
import {
  ILKKUN_MAP_SLOT_HEIGHT,
  MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS,
  MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS,
} from '../../../constants/mapUi';

export type JobLocationMapChrome = 'default' | 'mapOnlyPinReveal' | 'listingDetail' | 'registerListing';

interface JobLocationMapProps {
  address: string;
  /** ?????`initKey`/????????????. ??? ??`address`?? ???(?? ???). ??? ?? ?????? `address`??????????? ?????*/
  geocodeAddress?: string;
  /** profile.geo 등 저장 좌표 — 있으면 geocode 대신 핀 위치에 사용 */
  destinationCoords?: { lat: number; lng: number };
  /** ??? ?? ??????????? ???????? ??? + ?? */
  originAddress?: string;
  /** profile.geo 등 저장 출발 좌표 */
  originCoords?: { lat: number; lng: number };
  /** true ???? ????? ????(??? ??? ????? */
  routeLineHidden?: boolean;
  height?: string;
  className?: string;
  chrome?: JobLocationMapChrome;
  /** mapOnlyPinReveal ????? ??? ?? ?? */
  pinRevealClosedLabel?: string;
  /** mapOnlyPinReveal ????? ??? ?? ?? */
  pinRevealOpenLabel?: string;
  /** ??? ?????? ??? ???(?? ????) */
  infoBadgeLabel?: string;
  /** 출발지·도착지 마커/InfoWindow 뱃지 스타일 */
  badgeStyle?: MapBadgeStyle;
  /** navi 는 심부름 페이지만. 기본 straight = 출발·도착 직선 */
  routeDrawMode?: 'straight' | 'navi';
}


const DEFAULT_GEOCODE_FALLBACK = '??? ??????????123-45';

function coordKeyTag(coords: { lat: number; lng: number } | undefined): string {
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return '';
  return `@${coords.lat.toFixed(7)},${coords.lng.toFixed(7)}`;
}

/** ???????initKey?memo ??????? ?? ??? ???????????? ?????? ??? ??? ?? */
function effectiveAddressForMapKey(
  address: string | undefined | null,
  coords?: { lat: number; lng: number },
): string {
  const coordKey = coordKeyTag(coords);
  if (coordKey) return coordKey;
  if (address == null || address.trim() === '') return DEFAULT_GEOCODE_FALLBACK;
  const n = normalizeAddressForGeocode(address);
  return n || DEFAULT_GEOCODE_FALLBACK;
}

type Session = {
  initKey: string;
  chrome: JobLocationMapChrome;
  handle: MapMarkerHandle;
};

function isEndpointMapHandle(
  handle: MapMarkerHandle | { dispose?: () => void; map?: unknown; marker?: unknown; relocateDestination?: unknown } | null,
): handle is MapMarkerHandle {
  return !!handle && 'relocateDestination' in handle;
}

const JobLocationMapInner: React.FC<JobLocationMapProps> = ({
  address,
  geocodeAddress,
  destinationCoords,
  originAddress,
  originCoords,
  routeLineHidden = false,
  height = ILKKUN_MAP_SLOT_HEIGHT,
  className = '',
  chrome = 'default',
  pinRevealClosedLabel = '??? ??? ? ??',
  pinRevealOpenLabel = '?? ???',
  infoBadgeLabel = '도착지',
  badgeStyle,
  routeDrawMode = 'straight',
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  /** ?????????(??? ???) ?? ???????? ?????? ??? ?????? ???? */
  const mapInstanceRef = useRef<unknown>(null);
  const markerInstanceRef = useRef<unknown>(null);
  const mapSessionRef = useRef<Session | null>(null);
  /** ??? ?? ????????? ????????????? `relocateDestination` ???(??? prop ?????effect ? ?????? ??? ???) */
  const lastAuctionDestTagRef = useRef<string>('');
  const propsRef = useRef({
    initKey: '',
    chrome: 'default' as JobLocationMapChrome,
    addressToUse: DEFAULT_GEOCODE_FALLBACK,
    destLineForInfo: '',
    destinationCoords: undefined as { lat: number; lng: number } | undefined,
    originGeocode: '',
    originDisplay: '',
    originCoords: undefined as { lat: number; lng: number } | undefined,
    hideRouteLine: false,
    destinationInfoLabel: '도착지',
    badgeStyle: undefined as MapBadgeStyle | undefined,
    routeDrawMode: 'straight' as 'straight' | 'navi',
  });

  const [mapReady, setMapReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pinUnverified, setPinUnverified] = useState(false);

  const rawForGeocode = geocodeAddress !== undefined ? geocodeAddress : address;
  const addressToUse = useMemo(
    () => effectiveAddressForMapKey(rawForGeocode, destinationCoords),
    [rawForGeocode, destinationCoords],
  );

  const displayAddress = useMemo(
    () => (address && address.trim() !== '' ? address.trim() : `${DEFAULT_GEOCODE_FALLBACK} (?? ???)`),
    [address],
  );

  const destLineForInfo = useMemo(
    () =>
      String(address || '')
        .trim()
        .replace(/\s*\([^)]*\)\s*/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim() || displayAddress,
    [address, displayAddress],
  );

  const originTrim = useMemo(() => String(originAddress || '').trim(), [originAddress]);
  const originKey = useMemo(
    () => coordKeyTag(originCoords) || originTrim,
    [originCoords, originTrim],
  );

  const initKey = useMemo(
    () =>
      `${chrome}|${addressToUse}|${originKey}|${routeLineHidden ? '1' : '0'}|${infoBadgeLabel}|${badgeStyle ?? 'default'}|${routeDrawMode}`,
    [chrome, addressToUse, originKey, routeLineHidden, infoBadgeLabel, badgeStyle, routeDrawMode],
  );

  const bindImperativeRefs = (handle: MapMarkerHandle | null) => {
    mapInstanceRef.current = handle?.map ?? null;
    markerInstanceRef.current = handle?.marker ?? null;
  };

  propsRef.current = {
    initKey,
    chrome,
    addressToUse,
    destLineForInfo,
    destinationCoords,
    originGeocode: originTrim,
    originDisplay: originTrim,
    originCoords,
    hideRouteLine: routeLineHidden,
    destinationInfoLabel: infoBadgeLabel,
    badgeStyle,
    routeDrawMode,
  };

  const mountEndpointMap = async (el: HTMLElement, styleOverride?: MapBadgeStyle) => {
    const p = propsRef.current;
    const resolvedBadgeStyle = styleOverride ?? p.badgeStyle;
    const { handle, verified } = await initJobLocationEndpointMap(el, {
      destinationGeocode: p.addressToUse,
      destinationDisplay: p.destLineForInfo,
      destinationCoords: p.destinationCoords,
      originGeocode: p.originGeocode,
      originDisplay: p.originDisplay,
      originCoords: p.originCoords,
      hideRouteLine: p.hideRouteLine,
      destinationInfoLabel: p.destinationInfoLabel,
      badgeStyle: resolvedBadgeStyle,
      routeDrawMode: p.routeDrawMode,
    });
    return { handle: handle as MapMarkerHandle | null, verified };
  };

  /** ??? ?????DOM ?? ?? ??relayout ?? idle ??????useEffect)?????(??pan ???? ???) */
  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    el.style.width = '100%';
    el.style.height = height;
    el.style.minHeight = height;
  }, [height]);

  const lastScheduledHeightRef = useRef(height);

  /** ??? prop ???????????????idle ??? relayout */
  useEffect(() => {
    if (!mapReady) return;
    const m = mapSessionRef.current?.handle?.map as { relayout?: () => void } | undefined;
    if (!m) return;
    if (lastScheduledHeightRef.current === height) return;
    lastScheduledHeightRef.current = height;
    scheduleNaverMapContainerRelayoutOnMapIdle(m);
  }, [height, mapReady]);

  /** ?? 1???: SDK ?????????? ??? ??Map ??? (?????[]) */
  useEffect(() => {
    let cancelled = false;
    const el = mapRef.current;
    if (!el) {
      setLoading(false);
      setError(formatMapUserError(new Error('??????????? ???? ????????')));
      return;
    }

    (async () => {
      setLoading(true);
      setError(null);
      try {
        await new Promise((r) => setTimeout(r, 32));
        if (cancelled) return;

        await ensureNaverMapsReady();
        if (cancelled) return;

        await waitForMapContainerSize(el, { timeoutMs: 8000 });
        if (cancelled) return;

        const p2 = propsRef.current;
        const { handle: init, verified: mountVerified } = await mountEndpointMap(el, badgeStyle);
        if (cancelled) return;
        setPinUnverified(!mountVerified);
        if (!init) {
          setError(formatMapUserError(new Error('?????????? ??? ???????')));
          setLoading(false);
          return;
        }

        mapSessionRef.current = { initKey: p2.initKey, chrome: p2.chrome, handle: init };
        bindImperativeRefs(init);
        lastScheduledHeightRef.current = height;
        scheduleNaverMapContainerRelayoutOnMapIdle(init.map);
        lastAuctionDestTagRef.current = `${p2.initKey}\0${p2.destLineForInfo}`;
        setMapReady(true);
        setLoading(false);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          console.error('[JobLocationMap]', err);
          setError(formatMapUserError(err));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        mapSessionRef.current?.handle?.dispose?.();
      } catch {
        /* ignore */
      }
      mapSessionRef.current = null;
      bindImperativeRefs(null);
      lastAuctionDestTagRef.current = '';
      setMapReady(false);
      el.innerHTML = '';
    };
  }, []);

  /** ??? prop ??? ???????? ????????(??? ??? relayout) */
  useEffect(() => {
    if (!mapReady) return;

    let cancelled = false;

    const run = async () => {
      const el = mapRef.current;
      if (!el) return;

      const prev = mapSessionRef.current;
      const p = propsRef.current;
      if (!prev?.handle?.map) return;

      /* ??? initKey: ????????? ??? effect ? idle ??? relayout ??? ???????relayout ???(pan/zoom ???) */
      if (prev.initKey === p.initKey && prev.chrome === p.chrome) {
        const tag = `${p.initKey}\0${p.destLineForInfo}`;
        if (lastAuctionDestTagRef.current !== tag && isEndpointMapHandle(prev.handle)) {
          const relocate = prev.handle.relocateDestination;
          if (relocate) {
            try {
              const coords =
                p.destinationCoords &&
                Number.isFinite(p.destinationCoords.lat) &&
                Number.isFinite(p.destinationCoords.lng)
                  ? p.destinationCoords
                  : (await getCoordsFromAddressOrFallback(p.addressToUse)).coords;
              if (cancelled) return;
              relocate(coords, p.destLineForInfo);
              lastAuctionDestTagRef.current = tag;
              setPinUnverified(
                !(
                  p.destinationCoords &&
                  Number.isFinite(p.destinationCoords.lat) &&
                  Number.isFinite(p.destinationCoords.lng)
                ),
              );
            } catch {
              /* ignore */
            }
          }
        }
        return;
      }

      setError(null);
      try {
        await ensureNaverMapsReady();
        if (cancelled) return;

        try {
          prev.handle.dispose?.();
        } catch {
          /* ignore */
        }
        el.innerHTML = '';
        mapSessionRef.current = null;
        bindImperativeRefs(null);

        const { handle: init, verified } = await mountEndpointMap(el, badgeStyle);
        if (cancelled) return;
        setPinUnverified(!verified);
        if (!init) {
          setError(formatMapUserError(new Error('?????????? ??? ???????')));
          setLoading(false);
          return;
        }
        mapSessionRef.current = { initKey: p.initKey, chrome: p.chrome, handle: init };
        bindImperativeRefs(init);
        lastScheduledHeightRef.current = height;
        scheduleNaverMapContainerRelayoutOnMapIdle(init.map);
        lastAuctionDestTagRef.current = `${p.initKey}\0${p.destLineForInfo}`;
        setLoading(false);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          console.error('[JobLocationMap]', err);
          setError(formatMapUserError(err));
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [initKey, chrome, mapReady, height]);

  /**
   * ?? ??? ???: ResizeObserver??relayout ?? ???????? ??????? ??????????
   * ???????????? ??? ?????/ orientation ??????? (MatchRouteMap ????? ???).
   */
  useEffect(() => {
    let t: number | null = null;
    const run = () => {
      if (ilkkunSkipMapRelayoutForLikelyVirtualKeyboard()) return;
      scheduleNaverMapContainerRelayoutOnMapIdle(mapSessionRef.current?.handle?.map);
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

  return (
    <div
      className={`ilkkun-map-host relative w-full overflow-hidden rounded-xl bg-slate-900 shadow-none ${className}`.trim()}
    >
      {/* SDK ? ??div ???????? ??React children ??? */}
      <div
        ref={mapRef}
        data-ilk-map-badge={badgeStyle ?? 'default'}
        className={`map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui w-full bg-[#1a1a2e] ${
          mapReady && !loading && !error ? 'ilkkun-map-slot-visible' : ''
        }`.trim()}
      />

      {pinUnverified && !error && !loading && mapReady && (
        <div
          className="pointer-events-none absolute left-2 right-2 top-2 z-[19] rounded-lg border border-amber-500/35 bg-amber-950/92 px-2 py-1.5 text-center text-[9px] font-bold leading-snug text-amber-100/95 shadow-lg backdrop-blur-sm"
          role="status"
        >
          ?? ??????????? ?? ????????????????? ???????? ???????????? ?????? ?????????.
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/70 backdrop-blur-[2px]">
          <div className="relative">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-cyan-500/20 border-t-cyan-500"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 size={18} className="animate-pulse text-cyan-400" />
            </div>
          </div>
          <span className="mt-4 text-[10px] font-bold tracking-wide text-cyan-400/80">
            ???????? ???          </span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/90 p-6 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10">
            <AlertCircle size={20} className="text-rose-500" />
          </div>
          <span className="whitespace-pre-line text-xs font-bold text-white/90">{error}</span>
          <p className="mt-3 text-[10px] leading-relaxed text-white/40">
            PC ???? ?? <span className="font-mono text-white/50">.env</span> ?{' '}
            <span className="font-mono text-white/50">VITE_NAVER_MAP_NCP_CLIENT_ID</span> ? ?? ????? ? NCP
            ?? Maps Application ?? Web ??? URL(?? ?? ??)? ????? ?????.
          </p>
          <p className="mt-2 font-mono text-[9px] text-white/25">{ILKKUN_MAP_BUILD_TAG}</p>
          <div className="mt-4 flex justify-center">
            <a
              href={`https://map.naver.com/v5/search/${encodeURIComponent(displayAddress)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-green-500/40 bg-green-500/20 px-3 py-2 text-[10px] font-bold text-green-400 transition-colors hover:bg-green-500/30"
            >
              ??? ???? ??
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

function jobLocationMapPropsEqual(
  prev: Readonly<JobLocationMapProps>,
  next: Readonly<JobLocationMapProps>,
): boolean {
  if (prev.chrome !== next.chrome) return false;
  if (!Object.is(prev.height, next.height)) return false;
  if (prev.className !== next.className) return false;
  if (String(prev.address ?? '') !== String(next.address ?? '')) return false;
  if (String(prev.geocodeAddress ?? '') !== String(next.geocodeAddress ?? '')) return false;
  const prevDest = prev.destinationCoords;
  const nextDest = next.destinationCoords;
  if (
    prevDest?.lat !== nextDest?.lat ||
    prevDest?.lng !== nextDest?.lng
  ) {
    return false;
  }
  if (String(prev.originAddress ?? '') !== String(next.originAddress ?? '')) return false;
  const prevOrigin = prev.originCoords;
  const nextOrigin = next.originCoords;
  if (
    prevOrigin?.lat !== nextOrigin?.lat ||
    prevOrigin?.lng !== nextOrigin?.lng
  ) {
    return false;
  }
  if (prev.routeLineHidden !== next.routeLineHidden) return false;
  if (String(prev.infoBadgeLabel ?? '') !== String(next.infoBadgeLabel ?? '')) return false;
  if (prev.badgeStyle !== next.badgeStyle) return false;
  if (prev.routeDrawMode !== next.routeDrawMode) return false;
  return true;
}

const JobLocationMap = memo(JobLocationMapInner, jobLocationMapPropsEqual);
export default JobLocationMap;
