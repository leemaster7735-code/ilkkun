/**
 * APK 최초(또는 권한 정책 갱신) 1회 — 설치·로그인 직후 권한 안내 화면 표시 여부.
 */
import { AppView } from '../../types';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

const STORAGE_KEY = 'ilkkun_native_perm_setup_done_v1';
/** 권한 항목 추가 시 bump — 기존 사용자에게 재안내 */
const SETUP_VERSION = 2;

export function isNativePermissionSetupDone(): boolean {
  if (!safeCapacitorIsNativeAppShell()) return true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { v?: number; done?: boolean };
    return parsed?.done === true && Number(parsed?.v) >= SETUP_VERSION;
  } catch {
    return false;
  }
}

export function markNativePermissionSetupDone(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: SETUP_VERSION, done: true, at: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

export function needsNativePermissionSetup(): boolean {
  return safeCapacitorIsNativeAppShell() && !isNativePermissionSetupDone();
}

export function resolveNativePermissionPrompt(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (explicit === false) return false;
  /** 설치 직후 일괄 안내 전·후에는 메뉴/지도에서 OS 팝업을 띄우지 않음 */
  return false;
}

/** 로그인·세션 복원 직후 이동할 화면 — 권한은 홈에서 알림창으로 순차 안내 */
export function resolvePostLoginView(): AppView {
  return AppView.MOBILE_DASHBOARD;
}
