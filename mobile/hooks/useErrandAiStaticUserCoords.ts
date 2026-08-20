import { useEffect, useState } from 'react';
import {
  isErrandAiNativeGpsSessionActive,
  isErrandAiProposalOverlayActive,
} from '../services/errand/errandAiMapGpsGate';
import { readLastErrandAiGps } from '../services/errand/errandAiLastGps';

export type ErrandMapLatLng = { lat: number; lng: number };

/** AI ON + WebView GPS OFF — FGS 캐시 좌표로 내 위치 핀(센서 이중 수집 없음) */
export function useErrandAiStaticUserCoords(
  enableUserGps: boolean,
  resetKey = '',
): ErrandMapLatLng | null {
  const [coords, setCoords] = useState<ErrandMapLatLng | null>(null);

  useEffect(() => {
    if (enableUserGps) {
      setCoords(null);
      return;
    }
    if (!isErrandAiNativeGpsSessionActive()) {
      setCoords(null);
      return;
    }
    const pull = () => {
      const p = readLastErrandAiGps();
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
      setCoords((prev) => {
        if (
          prev &&
          Math.abs(prev.lat - p.lat) < 1e-5 &&
          Math.abs(prev.lng - p.lng) < 1e-5
        ) {
          return prev;
        }
        return { lat: p.lat, lng: p.lng };
      });
    };
    pull();
    /**
     * AI 전면 상세는 지도 재생성 금지 — 캐시 좌표는 최초 1회만 쓰고
     * 이후 폴링은 하지 않는다(5초마다 핀·fitBounds 로 화면이 떨림).
     */
    if (isErrandAiProposalOverlayActive()) {
      return;
    }
    const id = window.setInterval(pull, 120_000);
    return () => window.clearInterval(id);
  }, [enableUserGps, resetKey]);

  return coords;
}
