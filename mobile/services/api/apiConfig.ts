/**
 * API 및 WebSocket URL 설정
 *
 * - 웹(브라우저): 기본은 현재 오리진 + /api (Vite 프록시)
 * - Android/iOS APK(프로덕션 빌드): VITE_CONFIG_API_BASE_URL 이 없으면 기본 `https://ilkkun.store/api` (다른 도메인이면 반드시 env·ilkkun_api_base 지정)
 * - LAN 개발: VITE_CONFIG_API_BASE_URL 또는 localStorage.setItem('ilkkun_api_base', 'http://192.168.x.x:8888/api')
 *
 * 파일·사진 전용 서버 분리, 환경변수 전체 목록: `deployConfig.ts` 참고
 */
import { ILKKUN_DEFAULT_PUBLIC_API_ORIGIN, normalizeApiBaseUrl } from '@ilkkun/api';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

const NATIVE_ALLOW_PRIVATE_API_LS = 'ilkkun_native_allow_private_api';

/**
 * APK/iOS 번들 빌드에 `.env`의 `VITE_CONFIG_API_BASE_URL=http://127.0.0.1:8888/api` 같은 값이 남으면
 * 브라우저(실서버 도메인 /api)는 정상 로그인이 되지만, 앱 WebView는 폰의 루프백으로 붙어 전부 실패한다.
 */
function apiBaseHostnameForCheck(raw: string): string {
  try {
    const n = normalizeApiBaseUrl(raw);
    const u = new URL(n);
    return u.hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isLocalOrPrivateApiHostname(host: string): boolean {
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '127.0.0.1' || host === '[::1]') return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  const m = /^172\.(\d+)\./.exec(host);
  if (m) {
    const oct = Number(m[1]);
    if (oct >= 16 && oct <= 31) return true;
  }
  return false;
}

function nativeProdAllowsPrivateApiOverride(): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(NATIVE_ALLOW_PRIVATE_API_LS) === '1';
  } catch {
    return false;
  }
}

function shouldDiscardApiBaseForNativeProd(candidate: string | undefined): boolean {
  const c = String(candidate || '').trim();
  if (!c) return false;
  return isLocalOrPrivateApiHostname(apiBaseHostnameForCheck(c));
}

/** ilkkun.store 웹에서 예전 개발용 ilkkun_api_base 가 남으면 요청이 타임아웃(60s+) 되며 Network 가 빨갛게 보임 */
function shouldDiscardApiBaseForWebProd(candidate: string | undefined): boolean {
  if (typeof window === 'undefined' || safeCapacitorIsNativeAppShell()) return false;
  try {
    const host = window.location.hostname.toLowerCase();
    const isStoreFamily = host === 'ilkkun.store' || host.endsWith('.ilkkun.store');
    if (!isStoreFamily) return false;
    return shouldDiscardApiBaseForNativeProd(candidate);
  } catch {
    return false;
  }
}

/**
 * 모바일 웹이 `m.{메인호스트}` · `www.{메인호스트}` 등에서 열릴 때 동일 오리진 /api 가 Node 가 아니거나
 * apex 와 다른 upstream 이면 광고·동기화가 실패할 수 있습니다. 공개 API 호스트(apex)로 맞춥니다.
 * `localStorage ilkkun_api_base` · `VITE_CONFIG_API_BASE_URL` 이 있으면 그대로 우선합니다.
 */
function canonicalMobileWebApiBaseFromHostname(): string | null {
  if (typeof window === 'undefined' || safeCapacitorIsNativeAppShell()) return null;
  try {
    const defaultHost = new URL(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN).hostname.toLowerCase();
    const host = window.location.hostname.toLowerCase();
    if (host === `www.${defaultHost}`) {
      return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
    }
    const m = host.match(/^m\.(.+)$/i);
    if (m && m[1] === defaultHost) {
      return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function getApiBaseUrl(): string {
  try {
    /**
     * vite build 번들에서는 보통 DEV=false. PROD 플래그 이슈·일부 빌드 체인에서 PROD가 어긋나도
     * 네이티브 앱이 PC 사설 IP로 붙는 것을 막기 위해 "개발 서버가 아닐 때"를 기준으로 잡는다.
     * (Capacitor live: Vite 서버 로드 시 DEV=true → LAN API 허용)
     */
    const isNativeBundledApp =
      typeof window !== 'undefined' && safeCapacitorIsNativeAppShell() && !import.meta.env.DEV;
    const allowPrivateNative = nativeProdAllowsPrivateApiOverride();
    const capacitorLanBundle =
      String((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ILKKUN_CAPACITOR_LAN_BUNDLE || '')
        .trim() === '1';

    /**
     * 번들 APK: 무조건 ilkkun.store API (문자·로그인과 웹 동일).
     * 예외: ILKKUN_APK_USE_LAN_API=1 로 빌드한 LAN 전용 번들 또는 localStorage 로 명시 허용.
     */
    if (
      typeof window !== 'undefined' &&
      safeCapacitorIsNativeAppShell() &&
      !import.meta.env.DEV &&
      !allowPrivateNative &&
      !capacitorLanBundle
    ) {
      return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
    }

    const ls =
      typeof window !== 'undefined' ? localStorage.getItem('ilkkun_api_base') : null;
    if (ls && ls.trim()) {
      const fromLs = normalizeApiBaseUrl(ls);
      const discardLs =
        (isNativeBundledApp &&
          !allowPrivateNative &&
          !capacitorLanBundle &&
          shouldDiscardApiBaseForNativeProd(fromLs)) ||
        shouldDiscardApiBaseForWebProd(fromLs);
      if (!discardLs) {
        if (typeof window !== 'undefined') {
          const pageHttps = window.location.protocol === 'https:';
          const apiHttp = fromLs.startsWith('http://');
          if (pageHttps && apiHttp) {
            console.warn(
              '[ilkkun] HTTPS 사이트인데 API가 http:// 입니다. 모바일 브라우저가 차단할 수 있습니다. 개발자도구 Application > Local Storage 에서 ilkkun_api_base 를 삭제하세요.'
            );
          }
          const host = window.location.hostname;
          const isLanOrLocal =
            /^(127\.|localhost|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(host);
          if (
            !isLanOrLocal &&
            (fromLs.includes('127.0.0.1') || fromLs.includes('192.168.') || fromLs.includes('localhost'))
          ) {
            console.warn(
              '[ilkkun] 배포 도메인에서 예전 개발용 API 주소(localStorage ilkkun_api_base)가 남아 있습니다. 삭제하면 같은 도메인 /api 로 붙습니다.'
            );
          }
        }
        return fromLs;
      }
      console.warn(
        '[ilkkun] APK/iOS 릴리스: ilkkun_api_base 가 로컬/사설망 주소라 무시합니다. 운영 API 로 연결합니다. (내부망 테스트는 localStorage ilkkun_native_allow_private_api=1)',
      );
    }

    const fromVite = (import.meta as any).env?.VITE_CONFIG_API_BASE_URL as string | undefined;
    if (fromVite && String(fromVite).trim()) {
      const v = normalizeApiBaseUrl(String(fromVite));
      const discardVite =
        (isNativeBundledApp &&
          !allowPrivateNative &&
          !capacitorLanBundle &&
          shouldDiscardApiBaseForNativeProd(v)) ||
        shouldDiscardApiBaseForWebProd(v);
      if (!discardVite) return v;
      console.warn(
        '[ilkkun] APK/iOS 릴리스: VITE_CONFIG_API_BASE_URL 이 로컬/사설망이라 무시합니다. 운영 빌드는 .env.production 에서 해당 변수를 비우거나 공인 도메인만 사용하세요.',
      );
    }

    const mobileWebCanonical = canonicalMobileWebApiBaseFromHostname();
    if (mobileWebCanonical) return mobileWebCanonical;

    if (typeof window !== 'undefined' && !safeCapacitorIsNativeAppShell()) {
      return `${window.location.origin.replace(/\/$/, '')}/api`;
    }

    // Capacitor APK/iOS: 번들(비-DEV)은 운영 API 고정. live Vite(DEV)일 때만 로컬 Node.
    if (safeCapacitorIsNativeAppShell()) {
      if (!import.meta.env.DEV) {
        return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
      }
      console.warn(
        '[ilkkun] 네이티브 개발(live): API 기본은 127.0.0.1:8888 입니다. 운영 API면 VITE_CONFIG_API_BASE_URL 또는 localStorage ilkkun_api_base 를 쓰세요.'
      );
      return normalizeApiBaseUrl('http://127.0.0.1:8888/api');
    }

    return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
  } catch {
    return normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);
  }
}

/**
 * 실시간 push — SSE `/api/jobs/events/stream` (서버 구현됨).
 * APK 기본 ON. 끄려면 `VITE_REALTIME_SSE_ENABLED=0`.
 * 레거시 WS 플래그(`VITE_REALTIME_WS_ENABLED`)도 동일하게 취급.
 */
export function isRealtimePushEnabled(): boolean {
  try {
    const raw = String(
      import.meta.env.VITE_REALTIME_SSE_ENABLED ??
        import.meta.env.VITE_REALTIME_WS_ENABLED ??
        '',
    )
      .trim()
      .toLowerCase();
    if (raw === '0' || raw === 'false' || raw === 'no') return false;
    if (raw === '1' || raw === 'true' || raw === 'yes') return true;
    /** 웹(모바일 사이트)도 매칭내역·구인 목록 SSE 수신 — 기본 ON */
    if (typeof window !== 'undefined') return true;
    return safeCapacitorIsNativeAppShell();
  } catch {
    return false;
  }
}

/** @deprecated — `isRealtimePushEnabled` 사용 */
export function isRealtimeWsEnabled(): boolean {
  return isRealtimePushEnabled();
}

/** API URL에서 WebSocket URL 생성 (레거시 — SSE 권장) */
export function getWsUrl(): string {
  try {
    const u = new URL(getApiBaseUrl());
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    const port = u.port || (u.protocol === 'https:' ? '443' : '80');
    return `${proto}//${u.hostname}:${port}/ws`;
  } catch {
    return 'ws://127.0.0.1:8888/ws';
  }
}

/** 구인·매칭 목록 SSE 스트림 URL (`login` 쿼리로 배차 제안 타깃팅) */
export function getJobsEventsStreamUrl(menuKey?: string, loginId?: string): string {
  try {
    const base = getApiBaseUrl().replace(/\/$/, '');
    const params = new URLSearchParams();
    if (menuKey) params.set('menu', menuKey);
    const login = String(loginId || '').trim().toLowerCase();
    if (login) params.set('login', login);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return `${base}/jobs/events/stream${qs}`;
  } catch {
    const params = new URLSearchParams();
    if (menuKey) params.set('menu', menuKey);
    const login = String(loginId || '').trim().toLowerCase();
    if (login) params.set('login', login);
    const fallbackQs = params.toString() ? `?${params.toString()}` : '';
    return `http://127.0.0.1:8888/api/jobs/events/stream${fallbackQs}`;
  }
}
