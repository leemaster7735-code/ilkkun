import { useState, useEffect, useCallback } from 'react';
import { safeCapacitorIsNativeAppShell } from '../services/utils/capacitorSafe';

export interface GeolocationState {
  lat: number | null;
  lng: number | null;
  loading: boolean;
  error: string | null;
  accuracy?: number;
}

async function readCurrentPosition(options?: PositionOptions): Promise<{
  lat: number;
  lng: number;
  accuracy?: number;
} | null> {
  const merged: PositionOptions = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 60000,
    ...options,
  };

  if (safeCapacitorIsNativeAppShell()) {
    try {
      const mod: any = await import('@capacitor/geolocation');
      const Geolocation = mod?.Geolocation;
      if (Geolocation?.getCurrentPosition) {
        const pos = await Geolocation.getCurrentPosition(merged);
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng, accuracy: pos?.coords?.accuracy };
        }
      }
    } catch {
      /* fall through */
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      () => resolve(null),
      merged,
    );
  });
}

/**
 * 브라우저 Geolocation API로 현재 위치 추적
 */
export function useGeolocation(options?: PositionOptions): GeolocationState & { refresh: () => void } {
  const [state, setState] = useState<GeolocationState>({
    lat: null,
    lng: null,
    loading: true,
    error: null,
  });

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: null }));

    void readCurrentPosition(options).then((pos) => {
      if (pos) {
        setState({
          lat: pos.lat,
          lng: pos.lng,
          loading: false,
          error: null,
          accuracy: pos.accuracy,
        });
        return;
      }
      setState({
        lat: null,
        lng: null,
        loading: false,
        error: 'Geolocation not supported',
      });
    });
  }, [options?.enableHighAccuracy, options?.timeout, options?.maximumAge]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...state, refresh };
}
