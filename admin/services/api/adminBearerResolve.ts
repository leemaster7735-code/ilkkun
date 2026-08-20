import { latin1SafeHeaderValue } from './latin1SafeHeader';

/** `index.html`의 `<meta name="ilkkun-admin-api-bearer" content="...">` — 서버에서만 채우면 재빌드 없이 동작(content 는 HTML에 노출됨). */
function readBearerFromMeta(): string {
  try {
    if (typeof document === 'undefined') return '';
    const el = document.querySelector('meta[name="ilkkun-admin-api-bearer"]');
    return latin1SafeHeaderValue(String(el?.getAttribute('content') ?? '').trim());
  } catch {
    return '';
  }
}

function isProductionAdminHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = String(window.location.hostname || '').toLowerCase();
  return h === 'admin.ilkkun.store' || h.endsWith('.admin.ilkkun.store');
}

/**
 * 관리자 API Bearer (우선순위):
 * - **운영 admin 호스트**: `index.html` meta 최우선 (JS 번들·브라우저 캐시 불일치 시에도 API 인증 유지)
 * - 그 외: 빌드 env → meta → sessionStorage → localStorage
 *
 * 값은 Fetch 헤더용으로 Latin-1 안전 문자만 남깁니다.
 */
export function resolveViteAdminBearer(): string {
  if (typeof window !== 'undefined' && isProductionAdminHost()) {
    const fromMeta = readBearerFromMeta();
    if (fromMeta) return fromMeta;
  }

  const env = import.meta.env as Record<string, string | undefined>;
  const fromEnv = latin1SafeHeaderValue(
    String(
      env.VITE_ADMIN_API_BEARER ||
        env.VITE_ILKKUN_ADMIN_TOKEN ||
        env.VITE_ADMIN_BEARER ||
        '',
    ).trim(),
  );

  if (fromEnv) return fromEnv;

  if (typeof window === 'undefined') {
    return '';
  }

  const fromMeta = readBearerFromMeta();
  if (fromMeta) return fromMeta;

  let fromSession = '';
  try {
    fromSession = latin1SafeHeaderValue(
      String(sessionStorage.getItem('ilkkun_admin_api_bearer') || '').trim() ||
        String(sessionStorage.getItem('ilkkun_admin_token') || '').trim(),
    );
  } catch {
    /* Safari 사생활 보호 등에서 sessionStorage 접근이 막힐 수 있음 */
  }
  if (fromSession) return fromSession;

  return latin1SafeHeaderValue(
    String(localStorage.getItem('ilkkun_admin_api_bearer') || '').trim() ||
      String(localStorage.getItem('ilkkun_admin_token') || '').trim(),
  );
}

let warnedEmptyAdminBearer = false;

/**
 * `memberSignupApi` 등 커스텀 헤더 맵에 관리자 인증을 붙입니다.
 * 일부 Nginx 설정에서 `Authorization` 만 업스트림으로 안 넘길 때 `X-Ilkkun-Admin-Token` 으로 통과하는 경우가 있습니다.
 *
 * `memberSignupApi` → `nodeAdminHeaders` 순환 참조를 피하기 위해 이 모듈에 둡니다.
 */
export function mergeNodeAdminAuthHeaders(headers: Record<string, string>): void {
  const bearer = resolveViteAdminBearer();
  if (!bearer) {
    if (typeof window !== 'undefined' && !warnedEmptyAdminBearer) {
      warnedEmptyAdminBearer = true;
      const h = String(window.location.hostname || '');
      if (h.includes('ilkkun') || h.includes('admin')) {
        console.warn(
          '[ilkkun-admin] 관리자 API Bearer가 비어 있습니다. 우선순위: 빌드 VITE_ADMIN_API_BEARER(또는 vite가 주입한 ILKKUN 동기화) → index.html meta → sessionStorage → localStorage.',
        );
      }
    }
    return;
  }
  headers.Authorization = `Bearer ${bearer}`;
  headers['X-Ilkkun-Admin-Token'] = bearer;
  headers['X-Ilkkun-Admin'] = bearer;
}
