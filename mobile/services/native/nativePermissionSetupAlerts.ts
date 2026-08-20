/**
 * APK 로그인 직후 — 앱 confirm 팝업 없이 OS 권한 창만 순서대로 표시.
 * 알림 → 위치(정밀) → 백그라운드 위치(Android) → 마이크 → 카메라
 * (배터리 절전 예외는 AI ON 시점 등 필요할 때만 별도 요청)
 */
import { setupFcmAfterLogin } from '../notification/fcmRegistration';
import {
  requestNativePermissionByKey,
  type NativePermissionSetupKey,
} from './nativeAppPermissions';
import {
  markNativePermissionSetupDone,
  needsNativePermissionSetup,
} from './nativePermissionSetup';

const PERM_KEYS: NativePermissionSetupKey[] = [
  'notifications',
  'location',
  'backgroundLocation',
  'microphone',
  'camera',
];

/** OS 권한 창 사이 간격 — 이중 다이얼로그 겹침 방지 */
const STEP_GAP_MS = 550;
/** 허용 시퀀스 종료 후 FCM(있을 때만) */
const FCM_AFTER_SETUP_MS = 1_800;

let running = false;
let scheduled = false;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

/** OS 시스템 권한 창만 순차 요청 — 앱 내 「허용하시겠습니까?」 confirm 없음 */
export async function runNativePermissionSetupAlertSequence(): Promise<void> {
  if (!needsNativePermissionSetup() || running) return;
  running = true;
  try {
    for (let i = 0; i < PERM_KEYS.length; i += 1) {
      const key = PERM_KEYS[i]!;
      try {
        await requestNativePermissionByKey(key);
      } catch (e) {
        console.warn('[native-perm] OS request failed', key, e);
      }
      if (i < PERM_KEYS.length - 1) {
        await sleep(STEP_GAP_MS);
      }
    }
    markNativePermissionSetupDone();

    window.setTimeout(() => {
      /** Firebase ready 여부와 무관 — ensure 가 Native getToken 안전 경로 사용 */
      void setupFcmAfterLogin().catch((e) => {
        console.warn('[native-perm] setupFcmAfterLogin', e);
      });
    }, FCM_AFTER_SETUP_MS);
  } catch (e) {
    console.warn('[native-perm] sequence aborted', e);
    try {
      markNativePermissionSetupDone();
    } catch {
      /* ignore */
    }
  } finally {
    running = false;
  }
}

/** 홈 진입 후 잠시 뒤 OS 권한 창 순차 시작 */
export function scheduleNativePermissionSetupAlerts(delayMs = 650): void {
  if (typeof window === 'undefined') return;
  if (!needsNativePermissionSetup() || running || scheduled) return;
  scheduled = true;
  window.setTimeout(() => {
    scheduled = false;
    void runNativePermissionSetupAlertSequence().catch((e) => {
      console.warn('[native-perm] schedule run failed', e);
      try {
        markNativePermissionSetupDone();
      } catch {
        /* ignore */
      }
    });
  }, Math.max(0, delayMs));
}
