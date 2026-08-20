import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, Navigation } from 'lucide-react';
import {
  ensureNaverMapsReady,
  formatMapUserError,
  getCoordsFromAddressOrFallback,
  initSingleRouteEndpointMap,
  initStraightLineTwoPointMap,
  ILKKUN_MAP_BUILD_TAG,
  ilkkunSkipMapRelayoutForLikelyVirtualKeyboard,
  resetNaverMapsLoader,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  type MapMarkerHandle,
  type StraightLineTwoPointHandle,
  waitForMapContainerSize,
} from '../../../services/map/mapService';
import {
  MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS,
  MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS,
} from '../../../constants/mapUi';
import { resolveErrandMapEnableUserGps } from '../../../services/errand/errandAiMapGpsGate';
import { useErrandAiStaticUserCoords } from '../../../hooks/useErrandAiStaticUserCoords';
import { parseUiRouteCoordinates, uiRouteFingerprint } from '../../../services/map/logisticsDualRoute';

export type MatchLocationMeta = { mode: 'gps' | 'fallback' | 'loading'; headline: string };

export type MatchRouteMapLatLng = { lat: number; lng: number };

export interface MatchRouteMapProps {
  workplaceAddress: string;
  fallbackOriginAddress?: string;
  /** 저장된 출발 좌표 — 유효하면 주소 geocode/가짜 폴백 대신 사용 */
  departureCoords?: MatchRouteMapLatLng | null;
  /** 저장된 도착 좌표 — 유효하면 주소 geocode/가짜 폴백 대신 사용 */
  destinationCoords?: MatchRouteMapLatLng | null;
  /** 서버 선계산 도로망 */
  uiRouteCoordinates?: Array<{ lat: number; lng: number } | [number, number]> | null;
  applicantType?: 'seeker' | 'posting';
  /**
   * 구직(seeker) 글에 매칭 신청이 없을 때: 상대(공고) 주소로 도착 핀·직선을 그리지 않고
   * 회원가입 주소 핀 + 실시간 GPS만 표시.
   */
  counterpartRouteHidden?: boolean;
  height?: string;
  className?: string;
  /** false 면 지도 GPS watch 비활성(AI 제안 등 백그라운드 GPS와 중복 방지) */
  enableUserGps?: boolean;
  onLocationMeta?: (meta: MatchLocationMeta) => void;
}

function isValidMatchCoords(c: MatchRouteMapLatLng | null | undefined): c is MatchRouteMapLatLng {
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

const DEFAULT_ADDR = '서울 강남구 역삼동 123-45';
const normalizeAddr = (a: string) => (a || '').replace(/\s*\([^)]*\)\s*/g, '').trim();

type MatchMapHandle = StraightLineTwoPointHandle | MapMarkerHandle;

/**
 * 매칭 확인·매칭내역 지도 — 심부름상세와 동일 DEP/ARR 풍선(`initStraightLineTwoPointMap`).
 */
const MatchRouteMapInner: React.FC<MatchRouteMapProps> = ({
  workplaceAddress,
  fallbackOriginAddress,
  departureCoords,
  destinationCoords,
  applicantType,
  counterpartRouteHidden = false,
  height = '350px',
  className = '',
  enableUserGps: enableUserGpsProp = false,
  uiRouteCoordinates = null,
}) => {
  const enableUserGps = resolveErrandMapEnableUserGps(enableUserGpsProp);
  const routeKey = `${normalizeAddr(workplaceAddress)}|${normalizeAddr(fallbackOriginAddress || '')}|${isValidMatchCoords(departureCoords) ? `${departureCoords.lat},${departureCoords.lng}` : ''}|${isValidMatchCoords(destinationCoords) ? `${destinationCoords.lat},${destinationCoords.lng}` : ''}|${uiRouteFingerprint(parseUiRouteCoordinates(uiRouteCoordinates))}`;
  const aiCachedUser = useErrandAiStaticUserCoords(enableUserGps, routeKey);
  const mapRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<MatchMapHandle | null>(null);
  const mountedRef = useRef(false);
  const gpsBadgeRef = useRef<HTMLDivElement>(null);
  const lastScheduledLayoutKeyRef = useRef('');

  const showGpsBadge = (active: boolean) => {
    const badge = gpsBadgeRef.current;
    if (!badge) return;
    if (active) {
      badge.style.display = 'flex';
      badge.style.visibility = 'visible';
      badge.style.pointerEvents = 'auto';
      badge.style.opacity = '0';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          badge.style.opacity = '1';
        });
      });
    } else {
      badge.style.opacity = '0';
      badge.style.visibility = 'hidden';
      badge.style.pointerEvents = 'none';
    }
  };

  const workplaceAddr = normalizeAddr(workplaceAddress) || DEFAULT_ADDR;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const originAddr = normalizeAddr(fallbackOriginAddress || '') || DEFAULT_ADDR;
  const originAddrRef = useRef(originAddr);
  originAddrRef.current = originAddr;

  const fullBleed = height === '100%';
  const routeAccent = applicantType === 'seeker' ? 'corporate' : 'personal';

  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    el.style.width = '100%';
    el.style.boxSizing = 'border-box';
    if (fullBleed) {
      el.style.position = 'absolute';
      el.style.top = '0';
      el.style.right = '0';
      el.style.bottom = '0';
      el.style.left = '0';
      el.style.height = '100%';
      el.style.minHeight = '100%';
    } else {
      el.style.position = 'relative';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.left = '';
      el.style.height = height;
      el.style.minHeight = height;
    }
  }, [height, fullBleed]);

  const layoutKey = `${height}|${fullBleed ? '1' : '0'}`;
  const layoutKeyRef = useRef(layoutKey);
  layoutKeyRef.current = layoutKey;

  useEffect(() => {
    const map = handleRef.current?.map as { relayout?: () => void } | undefined;
    if (!map) return;
    if (lastScheduledLayoutKeyRef.current === layoutKey) return;
    lastScheduledLayoutKeyRef.current = layoutKey;
    scheduleNaverMapContainerRelayoutOnMapIdle(map);
  }, [layoutKey]);

  useEffect(() => {
    let cancelled = false;
    const el = mapRef.current;
    if (!el) return;

    handleRef.current?.dispose?.();
    handleRef.current = null;
    mountedRef.current = false;
    setLoading(true);
    setError(null);

    const parseHeightPx = () => {
      const m = /^(\d+(?:\.\d+)?)px$/i.exec(String(height || '').trim());
      if (m) return Math.max(120, Math.round(Number(m[1])));
      return 350;
    };
    const fallbackPx = parseHeightPx();

    const mountMap = async (): Promise<MatchMapHandle | null> => {
      const originSnapshot = originAddrRef.current;
      if (counterpartRouteHidden) {
        const fromRes = isValidMatchCoords(departureCoords)
          ? { coords: { lat: Number(departureCoords.lat), lng: Number(departureCoords.lng) } }
          : await getCoordsFromAddressOrFallback(originSnapshot);
        return initSingleRouteEndpointMap(
          el,
          fromRes.coords,
          originSnapshot,
          'departure',
          '출발지',
        );
      }
      const pair = await Promise.all([
        isValidMatchCoords(departureCoords)
          ? Promise.resolve({
              coords: { lat: Number(departureCoords.lat), lng: Number(departureCoords.lng) },
            })
          : getCoordsFromAddressOrFallback(originSnapshot),
        isValidMatchCoords(destinationCoords)
          ? Promise.resolve({
              coords: { lat: Number(destinationCoords.lat), lng: Number(destinationCoords.lng) },
            })
          : getCoordsFromAddressOrFallback(workplaceAddr),
      ]);
      return initStraightLineTwoPointMap(el, pair[0].coords, pair[1].coords, {
        originAddress: originSnapshot,
        destinationAddress: workplaceAddr,
        enableUserGps,
        staticUserCoords: !enableUserGps ? aiCachedUser : null,
        registrantAccent: routeAccent,
        onUserGpsActiveChange: showGpsBadge,
        uiRouteCoordinates: parseUiRouteCoordinates(uiRouteCoordinates),
        routeDrawMode: 'navi',
      });
    };

    (async () => {
      try {
        await ensureNaverMapsReady();
        if (cancelled) return;

        await waitForMapContainerSize(el, {
          timeoutMs: 6500,
          fallbackHeightPx: fallbackPx,
          hostElement: el.parentElement,
        });
        if (cancelled || !el.isConnected) return;

        await new Promise<void>((r) => {
          requestAnimationFrame(() => requestAnimationFrame(() => r()));
        });
        if (cancelled || !el.isConnected) return;

        let direct = await mountMap();
        if (!direct && !cancelled && el.isConnected) {
          await new Promise((r) => setTimeout(r, 280));
          await ensureNaverMapsReady();
          if (!cancelled && el.isConnected) direct = await mountMap();
        }
        if (!direct && !cancelled && el.isConnected) {
          resetNaverMapsLoader();
          await new Promise((r) => setTimeout(r, 420));
          await ensureNaverMapsReady();
          if (!cancelled && el.isConnected) direct = await mountMap();
        }

        if (cancelled || !el.isConnected) {
          direct?.dispose?.();
          return;
        }

        if (direct) {
          handleRef.current = direct;
          mountedRef.current = true;
          lastScheduledLayoutKeyRef.current = layoutKeyRef.current;
          scheduleNaverMapContainerRelayoutOnMapIdle(direct.map as { relayout?: () => void });
          setLoading(false);
          setError(null);
        } else {
          setError(formatMapUserError(new Error('경로 지도를 붙이지 못했습니다.')));
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatMapUserError(err));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        handleRef.current?.dispose?.();
        handleRef.current = null;
      } catch {
        /* ignore */
      }
      mountedRef.current = false;
    };
  }, [
    workplaceAddr,
    originAddr,
    height,
    counterpartRouteHidden,
    routeAccent,
    departureCoords?.lat,
    departureCoords?.lng,
    destinationCoords?.lat,
    destinationCoords?.lng,
    enableUserGps,
    Boolean(!enableUserGps && aiCachedUser),
    routeKey,
  ]);

  useEffect(() => {
    let t: number | null = null;
    const run = () => {
      if (ilkkunSkipMapRelayoutForLikelyVirtualKeyboard()) return;
      const slot = mapRef.current;
      if (!slot?.isConnected) return;
      const map = handleRef.current?.map as { relayout?: () => void } | undefined;
      if (!map) return;
      scheduleNaverMapContainerRelayoutOnMapIdle(map);
    };
    const debouncedResize = () => {
      if (t != null) window.clearTimeout(t);
      t = window.setTimeout(() => {
        t = null;
        run();
      }, MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS);
    };
    window.addEventListener('resize', debouncedResize, { passive: true });
    const onOrientation = () => {
      if (t != null) window.clearTimeout(t);
      t = window.setTimeout(() => {
        t = null;
        run();
      }, MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS);
    };
    window.addEventListener('orientationchange', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('resize', debouncedResize);
      window.removeEventListener('orientationchange', onOrientation);
      if (t != null) window.clearTimeout(t);
    };
  }, []);

  return (
    <div
      className={
        className
          ? `ilkkun-map-host min-h-0 overflow-hidden rounded-xl bg-slate-900 ${fullBleed ? 'h-full' : ''} ${className}`
          : `ilkkun-map-host relative min-h-0 w-full overflow-hidden rounded-xl bg-slate-900 ${fullBleed ? 'h-full' : ''}`
      }
    >
      <div
        ref={mapRef}
        className={
          fullBleed
            ? `map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui absolute inset-0 min-h-0 h-full w-full bg-[#1a1a2e] ${
                !loading && !error ? 'ilkkun-map-slot-visible' : ''
              }`.trim()
            : `map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui relative h-full w-full bg-[#1a1a2e] ${
                !loading && !error ? 'ilkkun-map-slot-visible' : ''
              }`.trim()
        }
      />

      <div
        ref={gpsBadgeRef}
        style={{
          display: 'flex',
          opacity: 0,
          visibility: 'hidden',
          pointerEvents: 'none',
          transition: 'opacity 280ms ease-out',
        }}
        className={`absolute top-2 left-2 z-[6] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,.55)] ${
          routeAccent === 'corporate'
            ? 'border-violet-400 bg-violet-950'
            : 'border-amber-400 bg-amber-950'
        }`}
      >
        <Navigation
          size={12}
          className={`shrink-0 stroke-[2.5] ${routeAccent === 'corporate' ? 'text-violet-300' : 'text-amber-300'}`}
        />
        <span
          className={`text-[10px] font-black tracking-tight ${routeAccent === 'corporate' ? 'text-violet-100' : 'text-amber-100'}`}
        >
          실시간 내 위치
        </span>
      </div>

      {loading && !error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/90">
          <span className="text-[11px] font-bold tracking-wide text-blue-400/90">지도 로딩…</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/95 p-4">
          <AlertCircle size={22} className="mb-2 text-rose-500" />
          <span className="text-xs text-white/90 text-center font-medium">{error}</span>
          <p className="text-[9px] text-white/25 mt-1 font-mono">{ILKKUN_MAP_BUILD_TAG}</p>
        </div>
      )}
    </div>
  );
};

function matchRouteMapPropsEqual(
  prev: Readonly<MatchRouteMapProps>,
  next: Readonly<MatchRouteMapProps>,
): boolean {
  const wa = normalizeAddr(prev.workplaceAddress) || DEFAULT_ADDR;
  const wb = normalizeAddr(next.workplaceAddress) || DEFAULT_ADDR;
  if (wa !== wb) return false;
  const oa = normalizeAddr(prev.fallbackOriginAddress || '') || DEFAULT_ADDR;
  const ob = normalizeAddr(next.fallbackOriginAddress || '') || DEFAULT_ADDR;
  if (oa !== ob) return false;
  const prevDep = isValidMatchCoords(prev.departureCoords) ? prev.departureCoords : null;
  const nextDep = isValidMatchCoords(next.departureCoords) ? next.departureCoords : null;
  if ((prevDep?.lat ?? null) !== (nextDep?.lat ?? null) || (prevDep?.lng ?? null) !== (nextDep?.lng ?? null))
    return false;
  const prevDest = isValidMatchCoords(prev.destinationCoords) ? prev.destinationCoords : null;
  const nextDest = isValidMatchCoords(next.destinationCoords) ? next.destinationCoords : null;
  if (
    (prevDest?.lat ?? null) !== (nextDest?.lat ?? null) ||
    (prevDest?.lng ?? null) !== (nextDest?.lng ?? null)
  )
    return false;
  if (!Object.is(prev.height, next.height)) return false;
  if (prev.className !== next.className) return false;
  if (prev.applicantType !== next.applicantType) return false;
  if (!!prev.counterpartRouteHidden !== !!next.counterpartRouteHidden) return false;
  if (prev.onLocationMeta !== next.onLocationMeta) return false;
  if (
    uiRouteFingerprint(parseUiRouteCoordinates(prev.uiRouteCoordinates)) !==
    uiRouteFingerprint(parseUiRouteCoordinates(next.uiRouteCoordinates))
  )
    return false;
  return true;
}

const MatchRouteMap = React.memo(MatchRouteMapInner, matchRouteMapPropsEqual);
MatchRouteMap.displayName = 'MatchRouteMap';
export default MatchRouteMap;
