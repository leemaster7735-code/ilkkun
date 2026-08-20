/**
 * APK 설치·로그인 직후 AI 배차용 OS 권한 — Android 백그라운드 위치·배터리 예외.
 * AI ON 시 커스텀 confirm 대신 여기서 1회 받은 권한을 재사용한다.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import type { NativePermissionResult } from '../native/nativeAppPermissions';

interface ErrandAiOsGuideInstallPlugin {
  checkBackgroundLocation(): Promise<{
    granted?: boolean;
    supported?: boolean;
    foregroundGranted?: boolean;
  }>;
  requestBackgroundLocation(): Promise<{ granted?: boolean }>;
  isIgnoringBatteryOptimizations(): Promise<{ ignoring?: boolean; supported?: boolean }>;
  requestIgnoreBatteryOptimizations(): Promise<void>;
}

const ErrandAiOsGuide = registerPlugin<ErrandAiOsGuideInstallPlugin>('ErrandAiOsGuide');

export async function checkNativeBackgroundLocationPermission(): Promise<NativePermissionResult> {
  if (!safeCapacitorIsNativeAppShell()) return 'granted';
  if (Capacitor.getPlatform() !== 'android') return 'granted';
  try {
    const st = await ErrandAiOsGuide.checkBackgroundLocation();
    if (st.supported === false) return 'granted';
    return st.granted === true ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** OS 「항상 허용」 다이얼로그 — 설치·로그인 직후만 prompt=true */
export async function ensureNativeBackgroundLocationPermission(opts?: {
  prompt?: boolean;
}): Promise<NativePermissionResult> {
  if (!safeCapacitorIsNativeAppShell()) return 'granted';
  if (Capacitor.getPlatform() !== 'android') return 'granted';
  const prompt = opts?.prompt === true;
  try {
    const before = await ErrandAiOsGuide.checkBackgroundLocation();
    if (before.granted === true) return 'granted';
    if (!prompt) return 'denied';
    if (before.foregroundGranted === false) return 'denied';
    const res = await ErrandAiOsGuide.requestBackgroundLocation();
    return res.granted === true ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** Android 배터리 최적화 예외 — OS 시스템 다이얼로그 */
export async function ensureNativeBatteryOptimizationExemption(opts?: {
  prompt?: boolean;
}): Promise<NativePermissionResult> {
  if (!safeCapacitorIsNativeAppShell()) return 'granted';
  if (Capacitor.getPlatform() !== 'android') return 'granted';
  const prompt = opts?.prompt === true;
  try {
    const st = await ErrandAiOsGuide.isIgnoringBatteryOptimizations();
    if (st.supported === false || st.ignoring === true) return 'granted';
    if (!prompt) return 'denied';
    await ErrandAiOsGuide.requestIgnoreBatteryOptimizations();
    const after = await ErrandAiOsGuide.isIgnoringBatteryOptimizations();
    return after.ignoring === true ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}
