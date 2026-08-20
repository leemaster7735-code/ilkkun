import React, { useEffect, useMemo, useRef, useState, memo } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  ensureNaverMapsReady,
  getCoordsFromAddressOrFallback,
  initRealtimeMonitorMap,
  formatMapUserError,
  ILKKUN_MAP_BUILD_TAG,
  ilkkunSkipMapRelayoutForLikelyVirtualKeyboard,
  scheduleNaverMapContainerRelayoutOnMapIdle,
  waitForMapContainerSize,
  type MonitorMarkerInput,
  type MonitorPolylineInput,
  type RealtimeMonitorMapHandle,
} from '../../../services/map/mapService';
import {
  MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS,
  MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS,
} from '../../../constants/mapUi';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

export interface LocationItem {
  id: string | number;
  address?: string;
  lat?: number;
  lng?: number;
  name?: string;
  /** 구인·심부름 등 메뉴 구분 */
  segment?: string;
  category?: string;
  status?: string;
}

export interface RealtimeMonitorMapProps {
  stores: LocationItem[];
  members: LocationItem[];
  /** 심부름 출발–도착, 매칭 시 구인↔구직 직선 */
  polylines?: MonitorPolylineInput[];
  height?: string;
  className?: string;
}

function parseCoord(n: unknown): number | null {
  if (n === null || n === undefined || n === '') return null;
  if (typeof n === 'number') return Number.isFinite(n) ? n : null;
  if (typeof n === 'string') {
    const t = n.trim().replace(/,/g, '');
    if (!t) return null;
    const x = Number(t);
    return Number.isFinite(x) ? x : null;
  }
  const x = Number(n);
  return Number.isFinite(x) ? x : null;
}

function normAddrLite(a?: string): string {
  return (a || '').replace(/\s*\([^)]*\)\s*/g, '').replace(/\s+/g, ' ').trim();
}

function geocodeCacheKey(item: LocationItem): string {
  return `${String(item.id)}\u0001${normAddrLite(item.address)}`;
}

async function resolveCoordsCached(
  item: LocationItem,
  geocodeFn: (addr: string) => Promise<{ lat: number; lng: number }>,
  cache: Map<string, { lat: number; lng: number }>,
): Promise<{ lat: number; lng: number } | null> {
  const lat = parseCoord(item.lat);
  const lng = parseCoord(item.lng);
  if (lat != null && lng != null) {
    const coords = { lat, lng };
    cache.set(geocodeCacheKey(item), coords);
    return coords;
  }
  const key = geocodeCacheKey(item);
  const hit = cache.get(key);
  if (hit) return hit;
  const addr = normAddrLite(item.address);
  if (!addr) return null;
  const c = await geocodeFn(addr);
  if (c) cache.set(key, c);
  return c;
}

function monitorPolylineKey(polys: MonitorPolylineInput[] | undefined): string {
  return (polys || [])
    .map((l) => `${l.id}\u0001${l.kind ?? ''}\u0001${l.from.lat},${l.from.lng}\u0001${l.to.lat},${l.to.lng}`)
    .join('\u0002');
}

function monitorDataKey(
  stores: LocationItem[],
  members: LocationItem[],
  polylines: MonitorPolylineInput[] | undefined,
): string {
  const row = (i: LocationItem) =>
    `${i.id}\u0001${i.lat ?? ''}\u0001${i.lng ?? ''}\u0001${normAddrLite(i.address)}\u0001${(i.name || '').trim()}\u0001${(i.segment || '').trim()}\u0001${(i.status || '').trim()}`;
  return `${stores.map(row).join('\u0002')}\u0003${members.map(row).join('\u0002')}\u0004${monitorPolylineKey(polylines)}`;
}

function buildDetailLine(item: LocationItem): string | undefined {
  const parts: string[] = [];
  if (item.segment?.trim()) parts.push(`[${item.segment.trim()}]`);
  if (item.category?.trim()) parts.push(`카테고리: ${item.category.trim()}`);
  if (item.status?.trim()) parts.push(`상태: ${item.status.trim()}`);
  const a = item.address?.trim();
  if (a) parts.push(a);
  if (item.id !== undefined && item.id !== '') {
    const idStr = String(item.id).trim();
    if (idStr) parts.push(`ID: ${idStr}`);
  }
  return parts.length > 0 ? parts.join('\n') : undefined;
}

const DEFAULT_MAP_HEIGHT = 400;

/**
 * 네이버 Map DOM — React state(폴링 데이터)와 분리해 최초 1회만 마운트.
 * 부모가 리렌더돼도 이 컴포넌트는 props 없음 → div·Map 인스턴스 유지.
 */
const RealtimeMonitorMapCanvas = memo(function RealtimeMonitorMapCanvas({
  mapRef,
  height,
  className,
  mapReady,
  hasError,
}: {
  mapRef: React.RefObject<HTMLDivElement | null | undefined>;
  height: string;
  className: string;
  mapReady: boolean;
  hasError: boolean;
}) {
  const mapHeightStyle =
    height === '100%' || height === '100vh'
      ? { height: '100%' as const, minHeight: `${DEFAULT_MAP_HEIGHT}px` }
      : { height, minHeight: height };

  return (
    <div
      ref={mapRef}
      style={mapHeightStyle}
      className={`map-container ilkkun-naver-map-root ilkkun-map-gpu-slot ilkkun-map-touch ilkkun-map-slot-ui w-full bg-slate-800 ${
        mapReady && !hasError ? 'ilkkun-map-slot-visible' : ''
      } ${className}`.trim()}
    />
  );
});

const RealtimeMonitorMapInner: React.FC<RealtimeMonitorMapProps> = ({
  stores,
  members,
  polylines,
  height = '400px',
  className = '',
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapHandleRef = useRef<RealtimeMonitorMapHandle | null>(null);
  const geocodeCacheRef = useRef(new Map<string, { lat: number; lng: number }>());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const dataKey = useMemo(() => monitorDataKey(stores, members, polylines), [stores, members, polylines]);

  useEffect(() => {
    return () => {
      mapHandleRef.current?.dispose();
      mapHandleRef.current = null;
      geocodeCacheRef.current.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const firstInit = !mapHandleRef.current;
      if (firstInit) {
        setLoading(true);
        setMapReady(false);
      }
      setError(null);

      const geocode = async (addr: string): Promise<{ lat: number; lng: number }> => {
        const r = await getCoordsFromAddressOrFallback(addr);
        return r.coords;
      };

      try {
        await ensureNaverMapsReady();
        if (cancelled) return;

        const storeCoords = await Promise.all(
          stores.map((s) => resolveCoordsCached(s, geocode, geocodeCacheRef.current)),
        );
        const memberCoords = await Promise.all(
          members.map((m) => resolveCoordsCached(m, geocode, geocodeCacheRef.current)),
        );
        if (cancelled) return;

        const markers: MonitorMarkerInput[] = [];

        stores.forEach((s, i) => {
          const c = storeCoords[i];
          if (!c) return;
          markers.push({
            id: String(s.id),
            lat: c.lat,
            lng: c.lng,
            type: 'store',
            label: s.name?.trim() || undefined,
            detail: buildDetailLine(s),
          });
        });

        members.forEach((m, i) => {
          const c = memberCoords[i];
          if (!c) return;
          markers.push({
            id: String(m.id),
            lat: c.lat,
            lng: c.lng,
            type: 'member',
            label: m.name?.trim() || undefined,
            detail: buildDetailLine(m),
          });
        });

        const el = mapRef.current;
        if (!el || !el.isConnected) {
          if (!cancelled) setLoading(false);
          return;
        }

        if (!mapHandleRef.current) {
          await waitForMapContainerSize(el, { timeoutMs: 8000 });
          if (cancelled || !el.isConnected) return;

          const handle = initRealtimeMonitorMap(el, markers, {
            markerTransitionMs: 200,
            polylines: polylines || [],
          });
          if (!handle) {
            if (!cancelled) {
              setError(formatMapUserError(new Error('네이버 지도를 만들지 못했습니다.')));
              setLoading(false);
            }
            return;
          }
          if (cancelled || !el.isConnected) {
            handle.dispose();
            return;
          }
          mapHandleRef.current = handle;
          setMapReady(true);
        } else {
          mapHandleRef.current.updateMarkers(markers, {
            animate: false,
            fitBounds: false,
            polylines: polylines || [],
          });
        }

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        console.error('[RealtimeMonitorMap]', err);
        if (!cancelled) {
          setError(formatMapUserError(err));
          setLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [dataKey]);

  useEffect(() => {
    let t: number | null = null;
    const run = () => {
      if (ilkkunSkipMapRelayoutForLikelyVirtualKeyboard()) return;
      scheduleNaverMapContainerRelayoutOnMapIdle(mapHandleRef.current?.map as { relayout?: () => void });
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
      className={`ilkkun-map-host relative w-full rounded-xl overflow-hidden border border-white/10 bg-slate-900/50 ${className}`}
    >
      <RealtimeMonitorMapCanvas
        mapRef={mapRef}
        height={height}
        className=""
        mapReady={mapReady}
        hasError={!!error}
      />

      <div className="absolute bottom-3 left-3 flex gap-2 z-10 pointer-events-none">
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/70 backdrop-blur border border-white/10">
          <div
            className="w-4 h-4 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]"
            title="상점"
          />
          <span className="text-[9px] text-white/80">상점</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/70 backdrop-blur border border-white/10">
          <div
            className="w-4 h-4 rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.6)]"
            title="개인회원"
          />
          <span className="text-[9px] text-white/80">개인회원</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/70 backdrop-blur border border-white/10">
          <div className="h-0.5 w-4 rounded bg-emerald-400" title={`${ERRAND_CATEGORY_CANONICAL} 구간`} />
          <span className="text-[9px] text-white/80">{ERRAND_CATEGORY_CANONICAL}</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/70 backdrop-blur border border-white/10">
          <div className="h-0.5 w-4 rounded bg-sky-400" title="매칭 구간" />
          <span className="text-[9px] text-white/80">매칭</span>
        </div>
      </div>

      {loading && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-sm z-20 pointer-events-none">
          <div className="w-12 h-12 rounded-full border-2 border-blue-500/20 border-t-blue-500 animate-spin flex items-center justify-center">
            <Loader2 size={18} className="text-blue-400" />
          </div>
          <span className="text-[10px] font-bold text-blue-400/60 mt-3">지도 로딩 중...</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 z-20 p-4">
          <AlertCircle size={24} className="text-rose-500 mb-2" />
          <span className="text-xs text-white/90 text-center font-medium">{error}</span>
          <p className="text-[10px] text-white/40 mt-2 text-center">
            네이버 클라우드 Maps Client ID·Web 서비스 URL을 확인해 주세요.
          </p>
          <p className="text-[9px] text-white/25 mt-1 font-mono">{ILKKUN_MAP_BUILD_TAG}</p>
        </div>
      )}

      {!error && !loading && (
        <div className="absolute bottom-3 right-3 z-10 px-2 py-0.5 rounded bg-black/40 text-[8px] text-white/40 pointer-events-none">
          네이버 지도 · {ILKKUN_MAP_BUILD_TAG}
        </div>
      )}
    </div>
  );
};

function realtimeMonitorMapPropsEqual(
  prev: Readonly<RealtimeMonitorMapProps>,
  next: Readonly<RealtimeMonitorMapProps>,
): boolean {
  if (!Object.is(prev.height, next.height)) return false;
  if (prev.className !== next.className) return false;
  return (
    monitorDataKey(prev.stores, prev.members, prev.polylines) ===
    monitorDataKey(next.stores, next.members, next.polylines)
  );
}

const RealtimeMonitorMap = memo(RealtimeMonitorMapInner, realtimeMonitorMapPropsEqual);
export default RealtimeMonitorMap;
