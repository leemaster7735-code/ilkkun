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
  getCoordsFromAddress,
  ILKKUN_MAP_BUILD_TAG,
  initStraightLineTwoPointMap,
  normalizeAddressForGeocode,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  waitForMapContainerSize,
  type StraightLineTwoPointHandle,
} from '../../../services/map/mapService';
import { nativeErrandMapForceResetPresentation } from '../../../services/map/nativeErrandMapBridge';
import { parseUiRouteCoordinates, uiRouteFingerprint } from '../../../services/map/logisticsDualRoute';
import {
  getErrandLiveRoute,
  getErrandLiveRouteServerSnapshot,
  subscribeErrandLiveRoute,
} from '../../../services/errand/errandLiveRouteStore';
import MapLazyLoadPreview from './MapLazyLoadPreview';
import { useInteractiveMapScrollIsolation } from './useInteractiveMapScrollIsolation';
import {
  isErrandAiNativeGpsSessionActive,
  resolveErrandMapEnableUserGps,
} from '../../../services/errand/errandAiMapGpsGate';
import { readLastErrandAiGps } from '../../../services/errand/errandAiLastGps';

export type ErrandMapLatLng = { lat: number; lng: number };

export interface ErrandStraightLineMapProps {
  departureLine: string;
  destinationLine: string;
  /** 저장된 출발 좌표 — 유효하면 주소 geocode/가짜 폴백 대신 사용(라벨은 departureLine) */
  departureCoords?: ErrandMapLatLng | null;
  /** 저장된 도착 좌표 — 유효하면 주소 geocode/가짜 폴백 대신 사용(라벨은 destinationLine) */
  destinationCoords?: ErrandMapLatLng | null;
  height?: string;
  className?: string;
  /** 이중 테두리 카드 안에 넣을 때 모서리·그림자 제거 */
  embedded?: boolean;
  /** true — 핀치·드래그 지도 조작(상세·매칭신청확인). embedded 와 함께 쓰면 scroll-embed 터치 제한 해제 */
  mapInteractive?: boolean;
  /** 출발·도착 외 실시간 GPS 마커. AI Native ON 이면 게이트가 OFF → FGS 캐시 정적 핀 */
  enableUserGps?: boolean;
  /** 등록자 유형 — 출발/도착 뱃지·내위치 마커 색 (매칭 지도와 동일 계열) */
  registrantAccent?: 'personal' | 'corporate';
  /** true — 「지도 보기」 클릭 전 SDK 미로드(목록·확인 모달 발열·API 절감) */
  lazyLoad?: boolean;
  /** lazyLoad 프리뷰 직선거리 라벨 */
  distanceLabel?: string | null;
  /** 서버 선계산 도로망 — 클라이언트 길찾기 호출 없음 */
  uiRouteCoordinates?: Array<{ lat: number; lng: number } | [number, number]> | null;
  /** 진행 중 이탈 재계산 동선을 이 글에 붙일 때 */
  listingId?: string | null;
}

function isValidMapCoords(c: ErrandMapLatLng | null | undefined): c is ErrandMapLatLng {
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
 * DB 저장 좌표(errandDepartureLat/Lng 등) 우선 — 동일 주소 재지오코딩·Naver API 호출 생략.
 */
async function resolveErrandMapEndpointCoords(
  line: string,
  stored: ErrandMapLatLng | null | undefined,
): Promise<{ coords: { lat: number; lng: number }; verified: boolean }> {
  if (isValidMapCoords(stored)) {
    return { coords: { lat: Number(stored.lat), lng: Number(stored.lng) }, verified: true };
  }
  try {
    const coords = await getCoordsFromAddress(line);
    if (Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
      return { coords, verified: true };
    }
  } catch {
    /* fall through */
  }
  throw new Error(`주소를 지도에 표시할 수 없습니다: ${normalizeAddressForGeocode(line) || line}`);
}

function coordsKey(c: ErrandMapLatLng | null | undefined): string {
  if (!isValidMapCoords(c)) return '';
  return `${Number(c.lat).toFixed(6)},${Number(c.lng).toFixed(6)}`;
}

const ErrandStraightLineMapInner: React.FC<ErrandStraightLineMapProps> = ({
  departureLine,
  destinationLine,
  departureCoords,
  destinationCoords,
  height = ILKKUN_MAP_SLOT_HEIGHT,
  className = '',
  embedded = true,
  mapInteractive = false,
  enableUserGps: enableUserGpsProp = false,
  registrantAccent = 'personal',
  lazyLoad = false,
  distanceLabel = null,
  uiRouteCoordinates = null,
  listingId = null,
}) => {
  /** AI ON → Native FGS 만 사용 (WebView GPS watch OFF). 캐시 좌표로 정적 핀 표시 */
  const enableUserGps = resolveErrandMapEnableUserGps(enableUserGpsProp);
  const [aiCachedUser, setAiCachedUser] = useState<ErrandMapLatLng | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<StraightLineTwoPointHandle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsHudOn, setGpsHudOn] = useState(false);
  const [dynamicActive, setDynamicActive] = useState(!lazyLoad);

  /** Native Map underlay/터치 가로채기 잔류 방지 — 심부름상세 지도 드래그 복구 */
  useEffect(() => {
    void nativeErrandMapForceResetPresentation();
  }, []);

  useInteractiveMapScrollIsolation(hostRef, mapInteractive && dynamicActive);

  const depN = useMemo(() => normalizeAddressForGeocode(departureLine), [departureLine]);
  const destN = useMemo(() => normalizeAddressForGeocode(destinationLine), [destinationLine]);
  const depCoordKey = coordsKey(departureCoords);
  const destCoordKey = coordsKey(destinationCoords);
  const liveRouteVersion = useSyncExternalStore(
    subscribeErrandLiveRoute,
    () => getErrandLiveRoute(listingId)?.atMs ?? 0,
    getErrandLiveRouteServerSnapshot,
  );
  const liveCoords = getErrandLiveRoute(listingId)?.coordinates;
  const resolvedRoute = liveCoords && liveCoords.length >= 2 ? liveCoords : uiRouteCoordinates;
  const routePolyKey = uiRouteFingerprint(parseUiRouteCoordinates(resolvedRoute));
  const routeKey = useMemo(
    () => `${depN}\u0001${destN}\u0001${depCoordKey}\u0001${destCoordKey}\u0001${routePolyKey}\u0001${listingId || ''}\u0001${liveRouteVersion}`,
    [depN, destN, depCoordKey, destCoordKey, routePolyKey, listingId, liveRouteVersion],
  );
  const staticUserKey = coordsKey(aiCachedUser);

  useEffect(() => {
    if (enableUserGps) {
      setAiCachedUser(null);
      return;
    }
    if (!isErrandAiNativeGpsSessionActive()) {
      setAiCachedUser(null);
      return;
    }
    const pull = () => {
      const p = readLastErrandAiGps();
      if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
        setAiCachedUser({ lat: p.lat, lng: p.lng });
      }
    };
    pull();
    /** 센서 호출 없음 — FGS 가 갱신한 캐시만 읽음(발열↓) */
    const id = window.setInterval(pull, 120_000);
    return () => window.clearInterval(id);
  }, [enableUserGps, routeKey]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const el = mapRef.current;
    if (!el) return;
    el.style.width = '100%';
    if (height === '100%') {
      el.style.height = '100%';
      el.style.minHeight = '100%';
      if (host) {
        host.style.minHeight = '100%';
        host.style.height = '';
      }
    } else {
      /* 다른 규칙이 높이를 0으로 덮는 경우 대비 */
      el.style.setProperty('height', height, 'important');
      el.style.setProperty('min-height', height, 'important');
      if (host) {
        host.style.setProperty('min-height', height, 'important');
        host.style.setProperty('height', height, 'important');
      }
    }
  }, [height]);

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

    if (!depN || !destN) {
      setLoading(false);
      return;
    }

    (async () => {
      setLoading(true);
      try {
        await ensureNaverMapsReady();
        if (cancelled) return;

        const [a, b] = await Promise.all([
          resolveErrandMapEndpointCoords(departureLine, departureCoords),
          resolveErrandMapEndpointCoords(destinationLine, destinationCoords),
        ]);
        if (cancelled) return;

        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const host = hostRef.current;
        const fallbackPx =
          height !== '100%'
            ? Number.parseInt(String(height).replace(/px|\s/g, ''), 10) ||
              Number.parseInt(String(ILKKUN_MAP_SLOT_HEIGHT).replace(/px|\s/g, ''), 10) ||
              350
            : undefined;
        await waitForMapContainerSize(el, {
          minHeight: 8,
          timeoutMs: 12000,
          fallbackHeightPx: fallbackPx,
          hostElement: host,
        });
        if (cancelled || !el.isConnected) return;

        const h = initStraightLineTwoPointMap(el, a.coords, b.coords, {
          originAddress: departureLine.trim(),
          destinationAddress: destinationLine.trim(),
          enableUserGps,
          staticUserCoords: !enableUserGps ? aiCachedUser : null,
          registrantAccent,
          onUserGpsActiveChange: (active) => gpsHudCbRef.current(!!active),
          uiRouteCoordinates: parseUiRouteCoordinates(resolvedRoute),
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
        setError(null);
      } catch (err) {
        if (!cancelled) {
          console.error('[ErrandStraightLineMap]', err);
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
    /** routeKey 에 주소·좌표가 직렬화됨 — coords 객체 참조 변경으로 재마운트 금지 */
  }, [routeKey, height, registrantAccent, enableUserGps, staticUserKey, lazyLoad, dynamicActive]);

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

  const showMap = depN && destN;
  const scrollEmbed = embedded && !mapInteractive;

  const shellRound = embedded && !mapInteractive ? 'rounded-none overflow-hidden border-0' : 'rounded-[0.95rem]';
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

  if (lazyLoad && !dynamicActive) {
    return (
      <MapLazyLoadPreview
        height={height}
        className={className}
        embedded={embedded}
        departureLine={departureLine.trim()}
        destinationLine={destinationLine.trim()}
        distanceLabel={distanceLabel}
        onExpand={handleExpandMap}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      className={`ilkkun-map-host relative w-full shrink-0 overflow-hidden bg-[#0c1018] ${scrollEmbed ? 'ilkkun-map-embed-in-scroll' : ''} ${mapInteractive ? 'ilkkun-map-interactive' : ''} ${shellRound} ${shellRing} ${className}`.trim()}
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

      {enableUserGps || aiCachedUser ? (
        <div
          className={`pointer-events-none absolute left-2 top-2 z-[6] flex items-center gap-1 rounded-lg px-2 py-1 shadow-[0_4px_16px_rgba(0,0,0,.55)] transition-opacity duration-300 ${
            registrantAccent === 'corporate'
              ? 'border-2 border-violet-400 bg-violet-950/90'
              : 'border-2 border-amber-400 bg-amber-950/90'
          } ${gpsHudOn || !!aiCachedUser ? 'opacity-100' : 'opacity-40'}`}
        >
          <Navigation
            size={11}
            className={`shrink-0 stroke-[2.6] ${registrantAccent === 'corporate' ? 'text-violet-300' : 'text-amber-300'}`}
          />
          <span
            className={`text-[10px] font-black tracking-tight ${registrantAccent === 'corporate' ? 'text-violet-100' : 'text-amber-100'}`}
          >
            {enableUserGps ? '실시간 내 위치' : '내 위치(AI)'}
          </span>
        </div>
      ) : null}
    </div>
  );
};

function propsEqual(
  prev: Readonly<ErrandStraightLineMapProps>,
  next: Readonly<ErrandStraightLineMapProps>,
): boolean {
  if (normalizeAddressForGeocode(prev.departureLine) !== normalizeAddressForGeocode(next.departureLine))
    return false;
  if (normalizeAddressForGeocode(prev.destinationLine) !== normalizeAddressForGeocode(next.destinationLine))
    return false;
  if (coordsKey(prev.departureCoords) !== coordsKey(next.departureCoords)) return false;
  if (coordsKey(prev.destinationCoords) !== coordsKey(next.destinationCoords)) return false;
  if (!Object.is(prev.height, next.height)) return false;
  if (prev.className !== next.className) return false;
  if (prev.embedded !== next.embedded) return false;
  if (!!prev.mapInteractive !== !!next.mapInteractive) return false;
  if (!!prev.enableUserGps !== !!next.enableUserGps) return false;
  if (prev.registrantAccent !== next.registrantAccent) return false;
  if (!!prev.lazyLoad !== !!next.lazyLoad) return false;
  if (prev.distanceLabel !== next.distanceLabel) return false;
  if (String(prev.listingId || '') !== String(next.listingId || '')) return false;
  if (
    uiRouteFingerprint(parseUiRouteCoordinates(prev.uiRouteCoordinates)) !==
    uiRouteFingerprint(parseUiRouteCoordinates(next.uiRouteCoordinates))
  )
    return false;
  return true;
}

const ErrandStraightLineMap = React.memo(ErrandStraightLineMapInner, propsEqual);
ErrandStraightLineMap.displayName = 'ErrandStraightLineMap';
export default ErrandStraightLineMap;
