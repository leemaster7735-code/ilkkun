/**
 * PC 관리자 — 네이버 Maps JavaScript API v3 로더 (geocoder 서브모듈)
 * @see https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=...&submodules=geocoder
 */

declare global {
  interface Window {
    naver: unknown;
    __ILKKUN_NAVER_MAP_NCP_CLIENT_ID__?: string;
  }
}

const NAVER_MAPS_SCRIPT_SEL = 'script[src*="oapi.map.naver.com/openapi/v3/maps.js"]';

/** 문서에 네이버 v3 maps.js(구 openapi / 신 oapi) 태그가 있는지 */
function queryAnyNaverMapsScript(): HTMLScriptElement | null {
  const list = document.querySelectorAll('script[src*="maps.js"]');
  for (const n of list) {
    const src = (n as HTMLScriptElement).getAttribute('src') || '';
    if (src.includes('oapi.map.naver.com') || src.includes('openapi.map.naver.com')) {
      return n as HTMLScriptElement;
    }
  }
  return null;
}

const logNaverLoader = (...args: unknown[]) => {
  if (import.meta.env.DEV) {
     
    console.log('[naverMapsLoader]', ...args);
  }
};

export function getNaverMapNcpClientId(): string {
  if (typeof window !== 'undefined') {
    const runtime = window.__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__;
    if (typeof runtime === 'string' && runtime.trim().length > 0) return runtime.trim();
  }
  const key = (import.meta as unknown as { env?: { VITE_NAVER_MAP_NCP_CLIENT_ID?: string } }).env
    ?.VITE_NAVER_MAP_NCP_CLIENT_ID;
  return typeof key === 'string' && key.trim().length > 0 ? key.trim() : '';
}

function getNaverNcpClientId(): string {
  return getNaverMapNcpClientId();
}

/** 빌드·런타임 모두 없으면 OSM(Leaflet) 폴백 사용 */
export function hasNaverMapClientConfigured(): boolean {
  return getNaverNcpClientId().length > 0;
}

function stripNaverSdkFromPage(): void {
  document.querySelectorAll(NAVER_MAPS_SCRIPT_SEL).forEach((n) => n.remove());
  try {
    delete (window as unknown as { naver?: unknown }).naver;
  } catch {
    (window as unknown as { naver?: unknown }).naver = undefined;
  }
}

/** 지도 표시에 필요한 코어만 대기. `Service.geocode`는 서브모듈 로드 순서에 따라 늦게 붙을 수 있어 여기서는 요구하지 않음(지오코딩은 `naverGeocode`에서 폴백). */
async function waitForNaverMapsReady(timeoutMs: number): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const n = (window as unknown as { naver?: { maps?: { Map?: unknown; LatLng?: unknown } } }).naver?.maps;
      if (n && typeof n.Map === 'function' && typeof n.LatLng === 'function') {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        reject(
          new Error(
            '네이버 지도 SDK를 불러오지 못했습니다. NCP 콘솔에서 Web 서비스 URL·Client ID·지도 API 사용을 확인하세요.',
          ),
        );
        return;
      }
      window.setTimeout(tick, 50);
    };
    tick();
  });
}

let naverReadySingleton: Promise<void> | null = null;

async function loadNaverScriptIfNeeded(timeoutMs: number): Promise<void> {
  if (typeof window === 'undefined') return;
  const n = (window as unknown as { naver?: { maps?: { Map?: unknown; LatLng?: unknown } } }).naver?.maps;
  if (n && typeof n.Map === 'function' && typeof n.LatLng === 'function') return;

  const clientId = getNaverNcpClientId();
  if (!clientId) {
    throw new Error(
      'VITE_NAVER_MAP_NCP_CLIENT_ID 가 비어 있습니다. .env 에 네이버 클라우드 Maps Client ID 를 설정하세요.',
    );
  }

  const existing = (document.querySelector(NAVER_MAPS_SCRIPT_SEL) as HTMLScriptElement | null) ?? queryAnyNaverMapsScript();

  if (!existing) {
    logNaverLoader('동적 script 삽입', { head: Boolean(document.head) });
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.charset = 'utf-8';
      /** geocoder: 주소→좌표. Web 서비스 URL에 실제 admin 도메인(예: https://admin.ilkkun.store/) 등록 필요 */
      script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=${encodeURIComponent(clientId)}&submodules=geocoder`;
      /** maps.js onload 직후에도 `window.naver`가 한 틱 늦게 붙는 경우가 있어 rAF로 한 박자 양보 */
      script.onload = () => {
        const finish = () => resolve();
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => requestAnimationFrame(finish));
        } else {
          window.setTimeout(finish, 0);
        }
      };
      script.onerror = () => reject(new Error('네이버 지도 SDK 스크립트 로드 실패'));
      document.head.appendChild(script);
    });
    return;
  }

  logNaverLoader('기존 maps.js 태그 재사용 대기', { src: existing.src?.slice(0, 80) });
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let pollId: number | null = null;
    const done = () => {
      if (settled) return;
      settled = true;
      if (pollId != null) window.clearInterval(pollId);
      resolve();
    };
    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      if (pollId != null) window.clearInterval(pollId);
      reject(new Error(msg));
    };
    const tryFinish = () => {
      const nm = (window as unknown as { naver?: { maps?: { Map?: unknown; LatLng?: unknown } } }).naver?.maps;
      if (nm && typeof nm.Map === 'function' && typeof nm.LatLng === 'function') done();
    };
    existing.addEventListener('load', tryFinish);
    existing.addEventListener('error', () => fail('네이버 지도 SDK 스크립트 오류'));
    const started = Date.now();
    const pollCap = Math.max(24_000, timeoutMs + 8000);
    pollId = window.setInterval(() => {
      tryFinish();
      if (!settled && Date.now() - started > pollCap) {
        fail('네이버 지도 SDK 준비 시간 초과');
      }
    }, 100);
    tryFinish();
  });
}

export const ensureNaverMapsReady = (timeoutMs: number = 28000): Promise<void> => {
  if (naverReadySingleton) return naverReadySingleton;

  naverReadySingleton = (async () => {
    const once = async () => {
      logNaverLoader('ensureNaverMapsReady: load + wait');
      await loadNaverScriptIfNeeded(timeoutMs);
      await waitForNaverMapsReady(timeoutMs);
      logNaverLoader('ensureNaverMapsReady: 준비됨');
    };
    try {
      await once();
    } catch {
      stripNaverSdkFromPage();
      await new Promise((r) => setTimeout(r, 450));
      await once();
    }
  })().catch((err) => {
    naverReadySingleton = null;
    throw err instanceof Error ? err : new Error(String(err));
  });

  return naverReadySingleton;
};

/**
 * 분리 지도 창 등: index.html 주입이 없거나 스크립트가 빠졌을 때 maps.js 를 head에 삽입.
 * 공식 엔드포인트는 oapi (openapi 도메인은 구버전 호환용으로 기존 태그만 인식).
 */
export function ensureNaverMapsScriptTagPresent(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const clientId = getNaverMapNcpClientId();
  if (!clientId) return Promise.resolve();

  const existing = queryAnyNaverMapsScript();
  if (existing) {
    const src = existing.getAttribute('src') || existing.src || '';
    const idOk =
      src.includes(`ncpClientId=${encodeURIComponent(clientId)}`) ||
      src.includes(`ncpClientId=${clientId}`) ||
      src.includes(encodeURIComponent(clientId));
    if (idOk) return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.charset = 'utf-8';
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=${encodeURIComponent(clientId)}&submodules=geocoder`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('네이버 maps.js 동적 삽입 실패 (네트워크·CSP·Client ID 확인)'));
    document.head.appendChild(script);
  });
}
