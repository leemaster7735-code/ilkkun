import { getMemberAdminApiBase } from '../admin/memberSignupApi';

/**
 * @deprecated `getMemberAdminApiBase()` 와 동일합니다. 신규 코드는 `adminNodeApiUrl()` 을 사용하세요.
 */
export function getAdminSpaNodeProxyOrigin(): string {
  return getMemberAdminApiBase();
}
