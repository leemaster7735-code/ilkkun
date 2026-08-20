/**
 * Phase 3 — Native Map layer bridge (Android OSMDroid behind WebView).
 * Web 브라우저·iOS 미지원 시 호출하지 않고 Naver JS SDK 폴백을 사용한다.
 */
import { registerPlugin } from '@capacitor/core';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

export type NativeErrandMapLeg = {
  id?: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  color?: string;
  fromLabel?: string;
  toLabel?: string;
  /** 서버 선계산 도로망 [lat,lng] */
  path?: Array<{ lat: number; lng: number }>;
};

export type NativeErrandMapLayout = {
  mapId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio?: number;
};

interface NativeErrandMapPlugin {
  setUnderlayActive(options: { active: boolean }): Promise<void>;
  forceResetPresentation(): Promise<void>;
  createMap(options: { mapId: string; interactive?: boolean }): Promise<{ ok: boolean }>;
  updateLayout(options: NativeErrandMapLayout): Promise<void>;
  setRoutes(options: { mapId: string; legs: NativeErrandMapLeg[] }): Promise<void>;
  setVisible(options: { mapId: string; visible: boolean }): Promise<void>;
  destroyMap(options: { mapId: string }): Promise<void>;
}

const NativeErrandMap = registerPlugin<NativeErrandMapPlugin>('NativeErrandMap', {
  web: () => ({
    setUnderlayActive: async () => {},
    forceResetPresentation: async () => {},
    createMap: async () => ({ ok: false }),
    updateLayout: async () => {},
    setRoutes: async () => {},
    setVisible: async () => {},
    destroyMap: async () => {},
  }),
});

/** APK Native Shell 에서 NativeErrandMap 플러그인을 쓸 수 있는지 */
export function isNativeErrandMapPoCAvailable(): boolean {
  return safeCapacitorIsNativeAppShell();
}

export async function nativeErrandMapForceResetPresentation(): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.forceResetPresentation();
  } catch {
    /* ignore */
  }
}

export async function nativeErrandMapSetUnderlayActive(active: boolean): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.setUnderlayActive({ active });
  } catch {
    /* ignore */
  }
}

export async function nativeErrandMapCreate(
  mapId: string,
  interactive = true,
): Promise<boolean> {
  if (!isNativeErrandMapPoCAvailable()) return false;
  try {
    const ret = await NativeErrandMap.createMap({ mapId, interactive });
    return !!ret?.ok;
  } catch {
    return false;
  }
}

export async function nativeErrandMapUpdateLayout(layout: NativeErrandMapLayout): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.updateLayout({
      ...layout,
      devicePixelRatio: layout.devicePixelRatio ?? window.devicePixelRatio ?? 1,
    });
  } catch {
    /* best-effort layout sync */
  }
}

export async function nativeErrandMapSetRoutes(
  mapId: string,
  legs: ReadonlyArray<NativeErrandMapLeg>,
): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.setRoutes({ mapId, legs: [...legs] });
  } catch {
    /* ignore */
  }
}

export async function nativeErrandMapSetVisible(mapId: string, visible: boolean): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.setVisible({ mapId, visible });
  } catch {
    /* ignore */
  }
}

export async function nativeErrandMapDestroy(mapId: string): Promise<void> {
  if (!isNativeErrandMapPoCAvailable()) return;
  try {
    await NativeErrandMap.destroyMap({ mapId });
  } catch {
    /* ignore */
  }
}
