/**
 * 심부름 진행 중 — AI OFF 여도 위치만 서버에 올려 이탈 재계산을 받는다.
 * Native FGS 가 이미 올리면 JS POST 는 건너뛴다.
 */
import { useEffect } from 'react';
import { hasActiveMemberTradeProgressForMenu } from '../services/menuIsolation/menuActiveProgressTradeChat';
import { readLastErrandAiGps, rememberErrandAiGps } from '../services/errand/errandAiLastGps';
import { postErrandDriverLocation } from '../services/errand/errandDispatchApi';
import { isErrandAiNativeRiderRunning } from '../services/errand/errandAiNativeRider';
import { readErrandAiSession } from '../services/errand/errandAiAutoDispatchSession';
import { isAppForeground } from '../services/realtime/appForegroundState';
import { safeCapacitorIsNativeAppShell } from '../services/utils/capacitorSafe';

/** 웹만. APK 위치는 Native FGS — WebView getCurrentPosition 반복 금지 */
const PROGRESS_LOC_MS = 90_000;

function readBrowserGps(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        resolve(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8_000, maximumAge: 15_000 },
    );
  });
}

export function useErrandProgressLiveRoute(authUserId?: string, userName?: string): void {
  useEffect(() => {
    const viewer = { authUserId, userName };
    if (!String(authUserId || '').trim()) return;
    if (typeof window === 'undefined') return;

    let cancelled = false;
    const nativeShell = safeCapacitorIsNativeAppShell();
    const tick = async () => {
      if (cancelled) return;
      if (!isAppForeground()) return;
      if (!hasActiveMemberTradeProgressForMenu('errand', viewer)) return;
      if (readErrandAiSession().enabled === true) return;
      if (isErrandAiNativeRiderRunning()) return;
      let pos = readLastErrandAiGps();
      /** APK — WebView GPS 센서 금지. 캐시(Native FGS)만 서버로 전달 */
      if (!pos && !nativeShell) pos = await readBrowserGps();
      if (!pos || cancelled) return;
      rememberErrandAiGps(pos);
      void postErrandDriverLocation({
        lat: pos.lat,
        lng: pos.lng,
        isOnline: false,
      });
    };

    void tick();
    const id = window.setInterval(() => {
      void tick();
    }, PROGRESS_LOC_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [authUserId, userName]);
}
