import { ILKKUN_DEFAULT_PUBLIC_API_ORIGIN } from '../constants';
import { normalizeApiBaseUrl } from './normalizeApiBase';

/**
 * 공개 GET(비로그인) 시 여러 베이스를 순차 시도할 목록.
 * `getResolvedApiBase` 는 앱별 `getApiBaseUrl()` (localStorage·Capacitor 반영).
 *
 * 순서 의도: **항상 `getResolvedApiBase()` 최우선** — PC 관리자가 저장한 Node API 와 동일 호스트·설정을 먼저 맞춤.
 * 그 다음 동일 오리진 `/api`, 마지막으로 운영 apex 폴백(ilkkun.store 패밀리).
 * (예전: apex 먼저 시도 → 다른 업스트림에서 나온 배너 JSON 이 먼저 채택되어 관리자 등록과 불일치할 수 있었음.)
 */
export function collectPublicApiBases(getResolvedApiBase: () => string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const t = normalizeApiBaseUrl(raw);
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };

  const apex = normalizeApiBaseUrl(ILKKUN_DEFAULT_PUBLIC_API_ORIGIN);

  if (typeof window !== 'undefined') {
    const proto = window.location.protocol;
    const h = window.location.hostname.toLowerCase();
    const isHttp = proto === 'http:' || proto === 'https:';
    const isStoreFamily = h === 'ilkkun.store' || h.endsWith('.ilkkun.store');

    push(getResolvedApiBase());

    if (isHttp) {
      push(`${window.location.origin}/api`);
    }

    if (isHttp && isStoreFamily) {
      push(apex);
    }
  } else {
    push(getResolvedApiBase());
  }

  return out;
}
