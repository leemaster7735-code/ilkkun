import React, { useEffect, useRef, useState } from 'react';
import { MapPin, AlertCircle, Loader2 } from 'lucide-react';
import { ensureKakaoMapsReady, getCoordsFromAddress, initMapWithMarker } from '../../../services/map/kakaoMapService';
import { geocodeAddressToCoords } from '../../../services/map/naverGeocode';
import { ensureNaverMapsReady, hasNaverMapClientConfigured } from '../../../services/map/naverMapsLoader';

interface JobLocationMapProps {
  address: string;
  height?: string;
  className?: string;
}

type MapBackend = 'naver' | 'kakao' | 'none';

function disposeNaverMap(map: { destroy?: () => void } | null): void {
  if (!map) return;
  try {
    map.destroy?.();
  } catch {
    /* ignore */
  }
}

const JobLocationMap: React.FC<JobLocationMapProps> = ({ address, height = '200px', className = '' }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backend, setBackend] = useState<MapBackend>('none');

  useEffect(() => {
    let isMounted = true;
    let naverMapInstance: { destroy?: () => void } | null = null;

    const loadMap = async () => {
      if (!address || address.trim() === '') {
        if (isMounted) {
          setLoading(false);
          setError('주소 정보가 없습니다.');
          setBackend('none');
        }
        return;
      }

      setLoading(true);
      setError(null);
      setBackend('none');

      const el = mapRef.current;
      if (el) el.innerHTML = '';

      const tryNaver = async (): Promise<boolean> => {
        if (!hasNaverMapClientConfigured()) return false;
        try {
          await ensureNaverMapsReady(14000);
          const coords = await geocodeAddressToCoords(address);
          if (!isMounted || !mapRef.current) return true;
          const win = window as unknown as {
            naver?: {
              maps?: {
                Map?: new (node: HTMLElement, opts: Record<string, unknown>) => { destroy?: () => void; relayout?: () => void };
                LatLng?: new (lat: number, lng: number) => unknown;
                Marker?: new (opts: Record<string, unknown>) => unknown;
              };
            };
          };
          const maps = win.naver?.maps;
          if (!maps?.Map || !maps?.LatLng || !maps?.Marker) return false;

          const center = new maps.LatLng(coords.lat, coords.lng);
          const map = new maps.Map(mapRef.current, {
            center,
            zoom: 17,
            zoomControl: true,
          });
          naverMapInstance = map;
          new maps.Marker({ position: center, map });
          window.requestAnimationFrame(() => {
            try {
              map.relayout?.();
            } catch {
              /* ignore */
            }
          });
          if (isMounted) {
            setBackend('naver');
            setLoading(false);
            setError(null);
          }
          return true;
        } catch (e) {
           
          console.warn('[JobLocationMap] Naver Maps 실패, Kakao로 시도합니다.', e);
          disposeNaverMap(naverMapInstance);
          naverMapInstance = null;
          return false;
        }
      };

      const tryKakao = async (): Promise<void> => {
        await ensureKakaoMapsReady(9000);
        const coords = await getCoordsFromAddress(address);
        if (isMounted && mapRef.current) {
          initMapWithMarker(mapRef.current, coords);
          setBackend('kakao');
          setLoading(false);
          setError(null);
        }
      };

      try {
        const naverOk = await tryNaver();
        if (naverOk) return;
        await tryKakao();
      } catch (err: unknown) {
        if (!isMounted) return;
         
        console.error('Map Error:', err);
        const msg = (err as { message?: string })?.message?.toString() || '';

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const domainHint = origin
          ? `\n\n[도메인 등록]\n카카오: 플랫폼 Web에 ${origin}\n네이버: NCP Maps Web 서비스 URL에 동일 도메인을 등록하세요.`
          : '';

        if (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('sdk')) {
          setError('지도를 불러올 수 없습니다.' + domainHint);
        } else if (msg.toLowerCase().includes('services')) {
          setError('지도 서비스 라이브러리를 불러오지 못했습니다.' + domainHint);
        } else if (msg.toLowerCase().includes('address')) {
          setError('위치 정보를 찾을 수 없습니다.');
        } else {
          setError('지도를 불러올 수 없습니다.' + domainHint);
        }
        setLoading(false);
        setBackend('none');
      }
    };

    void loadMap();

    return () => {
      isMounted = false;
      disposeNaverMap(naverMapInstance);
      naverMapInstance = null;
    };
  }, [address]);

  const badgeLabel = backend === 'naver' ? 'NAVER MAPS' : backend === 'kakao' ? 'KAKAO MAPS' : '';

  return (
    <div
      className={`group relative w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 shadow-lg ${className}`}
    >
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20">
            <MapPin size={12} className="text-cyan-400" />
          </div>
          <span className="max-w-[min(100%,280px)] truncate text-[10px] font-bold text-white/90 drop-shadow-md">{address}</span>
        </div>
      </div>

      <div
        ref={mapRef}
        style={{ height }}
        className={`w-full bg-slate-800 transition-opacity duration-500 ${loading || error ? 'opacity-0' : 'opacity-100'}`}
      />

      {loading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-sm">
          <div className="relative">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-cyan-500/20 border-t-cyan-500" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 size={18} className="animate-pulse text-cyan-400" />
            </div>
          </div>
          <span className="mt-4 text-[10px] font-bold uppercase tracking-widest text-cyan-400/60">지도 로딩…</span>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/90 p-6 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10">
            <AlertCircle size={20} className="text-rose-500" />
          </div>
          <span className="whitespace-pre-line text-xs font-bold text-white/80">{error}</span>
          <p className="mt-2 text-[10px] leading-relaxed text-white/30">
            주소 형식·네트워크·지도 콘솔(Web 서비스 URL)을 확인해 주세요.
          </p>
        </div>
      )}

      {badgeLabel ? (
        <div className="absolute bottom-2 right-2 z-10 opacity-40 transition-opacity group-hover:opacity-100">
          <div className="rounded-md border border-white/5 bg-black/40 px-2 py-0.5 font-['Gugi'] text-[8px] tracking-tighter text-white/40 backdrop-blur-md">
            {badgeLabel}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default JobLocationMap;
