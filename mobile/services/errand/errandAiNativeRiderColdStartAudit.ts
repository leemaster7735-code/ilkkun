/**
 * 콜드 스타트 — JS AI 세션 OFF인데 네이티브 FGS·prefs 찌꺼기가 남은 경우 강제 정리.
 */
import { readErrandAiSession } from './errandAiAutoDispatchSession';
import {
  getErrandAiNativeRiderStatus,
  stopErrandAiNativeRiderMode,
} from './errandAiNativeRider';
import { stopErrandAiNativeGps } from './errandAiNativeGps';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

let coldStartAuditDone = false;

/**
 * 앱 부트 1회 — `readErrandAiSession().enabled !== true` 이면 네이티브 상태를 조회하고
 * prefs·FGS 잔존 시 Rider FGS·legacy GPS watcher 를 모두 중지한다.
 */
export async function auditErrandAiNativeRiderOnColdStart(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (coldStartAuditDone) return;
  coldStartAuditDone = true;

  if (readErrandAiSession().enabled === true) return;

  let prefEnabled = false;
  let serviceRunning = false;
  try {
    const status = await getErrandAiNativeRiderStatus();
    prefEnabled = status.prefEnabled;
    serviceRunning = status.serviceRunning;
  } catch (e) {
    console.warn('[errand-ai-native-rider] cold-start status read failed — forcing stop', e);
    prefEnabled = true;
    serviceRunning = true;
  }

  if (!prefEnabled && !serviceRunning) return;

  console.info('[errand-ai-native-rider] cold-start audit: stale native rider detected', {
    prefEnabled,
    serviceRunning,
  });
  await stopErrandAiNativeRiderMode();
  await stopErrandAiNativeGps();
}
