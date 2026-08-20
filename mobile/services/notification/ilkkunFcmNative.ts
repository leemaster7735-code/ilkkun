/**
 * Native FCM 토큰 — Firebase 미초기화 시에도 크래시 없이 ready=false.
 */
import { registerPlugin } from '@capacitor/core';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

type IlkkunFcmPlugin = {
  isReady(): Promise<{ ready?: boolean }>;
  getToken(): Promise<{ ready?: boolean; token?: string; error?: string }>;
};

export type NativeFcmTokenResult = {
  ready: boolean;
  token: string | null;
  error?: string;
};

const IlkkunFcm = registerPlugin<IlkkunFcmPlugin>('IlkkunFcm', {
  web: {
    async isReady() {
      return { ready: false };
    },
    async getToken() {
      return { ready: false, token: '', error: 'web' };
    },
  },
});

export async function isNativeFirebaseReady(): Promise<boolean> {
  if (!safeCapacitorIsNativeAppShell()) return false;
  try {
    const r = await IlkkunFcm.isReady();
    return r?.ready === true;
  } catch {
    return false;
  }
}

/** FirebaseMessaging.getToken — 준비 안 됐으면 null (프로세스 종료 없음) */
export async function fetchNativeFcmTokenSafe(): Promise<string | null> {
  const r = await fetchNativeFcmTokenResult();
  return r.token;
}

/** getToken 결과+에러 — 회로차단/스킵 판단용 */
export async function fetchNativeFcmTokenResult(): Promise<NativeFcmTokenResult> {
  if (!safeCapacitorIsNativeAppShell()) {
    return { ready: false, token: null, error: 'not_native' };
  }
  try {
    const r = await IlkkunFcm.getToken();
    const token = String(r?.token || '').trim();
    const error = r?.error ? String(r.error) : undefined;
    if (token.length >= 20) {
      return { ready: r?.ready !== false, token, error };
    }
    if (error) {
      console.warn('[fcm] native getToken', error);
    }
    return {
      ready: r?.ready === true,
      token: null,
      error: error || (r?.ready ? 'getToken_empty' : 'firebase_not_initialized'),
    };
  } catch (e) {
    console.warn('[fcm] native getToken exception', e);
    return {
      ready: false,
      token: null,
      error: e instanceof Error ? e.message : 'getToken_exception',
    };
  }
}
