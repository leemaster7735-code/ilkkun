/**

 * APK(WebView) 런타임 권한 — AI 자동배차(위치)·맛대맛 음성(마이크)·등록(카메라).

 * Capacitor 플러그인으로 OS 권한 대화상자를 띄우고, 거부 시 안내 문구를 반환한다.

 *

 * ⚠ 메뉴·지도 진입 시 팝업 남발 방지: ensure* 기본 prompt=false.

 *    설치 직후 `runNativePermissionSetupBatch()` 또는 사용자 명시 동작(AI ON 등)만 prompt=true.

 */

import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

import { pushService } from '../notification/pushService';

import { resolveNativePermissionPrompt } from './nativePermissionSetup';



export type NativePermissionResult = 'granted' | 'denied' | 'unsupported';



export type NativePermissionPromptOpts = {

  /** true — OS 권한 창 요청. false — 확인만. 기본 false */

  prompt?: boolean;

  /** true — AI 배차용 정밀(fine) 위치 필수. coarse-only 거부 */

  requirePrecise?: boolean;

};



export const NATIVE_LOCATION_PERMISSION_DENIED_KO =

  '위치 권한이 필요합니다.\n휴대폰 설정 → 앱 → 일꾼 → 권한에서 「위치」를 「항상 허용」·정확한 위치(정밀)로 켠 뒤 AI 자동배차 ON을 다시 켜 주세요.';

/** AI 배차 — 대략(coarse)만 허용된 경우 */
export const NATIVE_LOCATION_PRECISE_REQUIRED_KO =
  '정확한 위치(정밀 GPS)가 필요합니다.\n설정 → 앱 → 일꾼 → 위치에서 「정확한 위치」를 켠 뒤 AI 자동배차를 다시 ON 해 주세요.';



export const NATIVE_MIC_PERMISSION_DENIED_KO =

  '마이크 권한이 필요합니다.\n휴대폰 설정 → 앱 → 일꾼 → 권한에서 「마이크」를 허용한 뒤 다시 시도해 주세요.';



export const NATIVE_CAMERA_PERMISSION_DENIED_KO =

  '카메라·사진 권한이 필요합니다.\n휴대폰 설정 → 앱 → 일꾼 → 권한에서 「카메라」·「사진」을 허용한 뒤 다시 시도해 주세요.';



export type NativePermissionSetupItemResult = {

  key: 'notifications' | 'location' | 'backgroundLocation' | 'batteryOptimization' | 'microphone' | 'camera';

  result: NativePermissionResult;

};



export type NativePermissionSetupKey = NativePermissionSetupItemResult['key'];



/** APK 최초 권한 안내 — 알림창 본문 (순차 1건씩) */
export const NATIVE_PERMISSION_SETUP_ALERTS: Record<
  NativePermissionSetupKey,
  { title: string; body: string }
> = {
  notifications: {
    title: '알림',
    body: '매칭·채팅·AI 자동배차 알림을 받으려면 알림 권한이 필요합니다.',
  },
  location: {
    title: '위치',
    body: '심부름 AI 자동배차·지도·내 위치 표시에 위치(GPS) 권한이 필요합니다. 「정확한 위치」를 권장합니다.',
  },
  backgroundLocation: {
    title: '백그라운드 위치',
    body: 'AI 자동배차는 화면이 꺼져도 주변 심부름을 받을 수 있도록 「항상 허용」 위치가 필요합니다.',
  },
  batteryOptimization: {
    title: '배터리',
    body: '절전·배터리 최적화가 켜져 있으면 AI 배차 알림·위치 전송이 중단될 수 있습니다.',
  },
  microphone: {
    title: '마이크',
    body: '맛대맛 음성 주문·채팅 음성 입력에 마이크 권한이 필요합니다.',
  },
  camera: {
    title: '카메라·사진',
    body: '등록 사진·프로필·채팅 이미지에 카메라·사진 권한이 필요합니다.',
  },
};



export function formatNativePermissionSetupAlert(key: NativePermissionSetupKey): string {
  const row = NATIVE_PERMISSION_SETUP_ALERTS[key];
  return `[${row.title}]\n\n${row.body}\n\n허용하시겠습니까?`;
}



/** 항목 1개 — OS 권한 창 요청 */
export async function requestNativePermissionByKey(
  key: NativePermissionSetupKey,
): Promise<NativePermissionResult> {
  switch (key) {
    case 'notifications':
      return ensureNativeNotificationPermission();
    case 'location':
      return ensureNativeLocationPermission({ prompt: true, requirePrecise: true });
    case 'backgroundLocation': {
      const { ensureNativeBackgroundLocationPermission } = await import(
        '../errand/errandAiInstallPermissions'
      );
      return ensureNativeBackgroundLocationPermission({ prompt: true });
    }
    case 'batteryOptimization': {
      const { ensureNativeBatteryOptimizationExemption } = await import(
        '../errand/errandAiInstallPermissions'
      );
      return ensureNativeBatteryOptimizationExemption({ prompt: true });
    }
    case 'microphone':
      return ensureNativeMicrophonePermission({ prompt: true });
    case 'camera':
      return ensureNativeCameraPermission({ prompt: true });
    default:
      return 'unsupported';
  }
}



/** 일반 지도 등 — fine 또는 coarse */
function locationPermGranted(state: Record<string, unknown> | null | undefined): boolean {

  if (!state) return false;

  const loc = String(state.location || '').trim();

  const coarse = String(state.coarseLocation || '').trim();

  return loc === 'granted' || coarse === 'granted';

}

/** AI 배차 — 정밀(fine) 필수. coarse-only 는 반경 오차로 배차 누락 */
function locationFinePermGranted(state: Record<string, unknown> | null | undefined): boolean {

  if (!state) return false;

  return String(state.location || '').trim() === 'granted';

}



function micPermGranted(state: Record<string, unknown> | null | undefined): boolean {

  if (!state) return false;

  const speech = String(state.speechRecognition || '').trim();

  const record = String(state.recordAudio || '').trim();

  const mic = String(state.microphone || '').trim();

  return speech === 'granted' || record === 'granted' || mic === 'granted';

}



function cameraPermGranted(state: Record<string, unknown> | null | undefined): boolean {

  if (!state) return false;

  const camera = String(state.camera || '').trim();

  const photos = String(state.photos || '').trim();

  return camera === 'granted' || photos === 'granted' || photos === 'limited';

}



function sleep(ms: number): Promise<void> {

  return new Promise((r) => window.setTimeout(r, ms));

}



/** 확인만 — OS 팝업 없음 */

export async function checkNativeLocationPermission(): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  try {

    const mod: any = await import('@capacitor/geolocation');

    const Geolocation = mod?.Geolocation;

    if (!Geolocation?.checkPermissions) return 'unsupported';

    const perm = await Geolocation.checkPermissions().catch(() => null);

    return locationPermGranted(perm) ? 'granted' : 'denied';

  } catch {

    return 'unsupported';

  }

}



/** AI 자동배차·지도 — 위치(GPS) 권한 */

export async function ensureNativeLocationPermission(

  opts?: NativePermissionPromptOpts,

): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  const prompt = resolveNativePermissionPrompt(opts?.prompt);

  const requirePrecise = opts?.requirePrecise === true;

  const grantedFn = requirePrecise ? locationFinePermGranted : locationPermGranted;

  try {

    const mod: any = await import('@capacitor/geolocation');

    const Geolocation = mod?.Geolocation;

    if (!Geolocation?.checkPermissions || !Geolocation?.requestPermissions) return 'unsupported';



    let perm = await Geolocation.checkPermissions().catch(() => null);

    if (grantedFn(perm)) return 'granted';

    if (!prompt) return 'denied';



    perm = await Geolocation.requestPermissions().catch(() => null);

    if (grantedFn(perm)) return 'granted';

    /** requestPermissions 이후 navigator.geolocation 폴백 금지 — OS 허용 창 이중 노출 방지 */
    return 'denied';

  } catch {

    return 'unsupported';

  }

}



export async function checkNativeMicrophonePermission(): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  try {

    const mod: any = await import('@capacitor-community/speech-recognition');

    const SpeechRecognition = mod?.SpeechRecognition;

    if (!SpeechRecognition?.checkPermissions) return 'unsupported';

    const perm = await SpeechRecognition.checkPermissions().catch(() => null);

    return micPermGranted(perm) ? 'granted' : 'denied';

  } catch {

    return 'unsupported';

  }

}



/** 맛대맛 AI 음성·채팅 — 마이크·음성 인식 권한 */

export async function ensureNativeMicrophonePermission(

  opts?: NativePermissionPromptOpts,

): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  const prompt = resolveNativePermissionPrompt(opts?.prompt);

  try {

    const mod: any = await import('@capacitor-community/speech-recognition');

    const SpeechRecognition = mod?.SpeechRecognition;

    if (!SpeechRecognition?.checkPermissions || !SpeechRecognition?.requestPermissions) {

      return 'unsupported';

    }



    let perm = await SpeechRecognition.checkPermissions().catch(() => null);

    if (micPermGranted(perm)) return 'granted';

    if (!prompt) return 'denied';



    perm = await SpeechRecognition.requestPermissions().catch(() => null);

    if (micPermGranted(perm)) return 'granted';



    return 'denied';

  } catch {

    return 'unsupported';

  }

}



export async function checkNativeCameraPermission(): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  try {

    const { Camera } = await import('@capacitor/camera');

    if (!Camera?.checkPermissions) return 'unsupported';

    const perm = await Camera.checkPermissions().catch(() => null);

    return cameraPermGranted(perm as Record<string, unknown>) ? 'granted' : 'denied';

  } catch {

    return 'unsupported';

  }

}



/** 등록·채팅 — 카메라·사진첩 */

export async function ensureNativeCameraPermission(

  opts?: NativePermissionPromptOpts,

): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  const prompt = resolveNativePermissionPrompt(opts?.prompt);

  try {

    const { Camera } = await import('@capacitor/camera');

    if (!Camera?.checkPermissions || !Camera?.requestPermissions) return 'unsupported';

    let perm = await Camera.checkPermissions().catch(() => null);

    if (cameraPermGranted(perm as Record<string, unknown>)) return 'granted';

    if (!prompt) return 'denied';

    perm = await Camera.requestPermissions({ permissions: ['camera', 'photos'] }).catch(() => null);

    if (cameraPermGranted(perm as Record<string, unknown>)) return 'granted';

    return 'denied';

  } catch {

    return 'unsupported';

  }

}



async function ensureNativeNotificationPermission(): Promise<NativePermissionResult> {

  if (!safeCapacitorIsNativeAppShell()) return 'granted';

  try {

    const perm = await pushService.requestPermission().catch(() => 'denied' as const);

    return perm === 'granted' ? 'granted' : 'denied';

  } catch {

    return 'unsupported';

  }

}



/**
 * APK 설치·로그인 직후 — OS 권한 창을 순서대로 1회 요청 (일괄·내부용).
 * 화면에서는 `requestNativePermissionByKey` + 알림창 순차 안내를 사용.
 */
export async function runNativePermissionSetupBatch(): Promise<NativePermissionSetupItemResult[]> {
  const out: NativePermissionSetupItemResult[] = [];
  if (!safeCapacitorIsNativeAppShell()) return out;

  const keys: NativePermissionSetupKey[] = [
    'notifications',
    'location',
    'backgroundLocation',
    'batteryOptimization',
    'microphone',
    'camera',
  ];
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    out.push({ key, result: await requestNativePermissionByKey(key) });
    if (i < keys.length - 1) await sleep(450);
  }
  return out;
}


