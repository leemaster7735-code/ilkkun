/**
 * PC 관리자 화면에서 `/registrations/phone/*` 등 Node API 호출용 베이스.
 * `getApiBaseUrl`은 services 레이어만 import하도록 분리(no-restricted-imports 회피).
 */
import { getApiBaseUrl } from '../api/getApiBaseUrl';

export function getRegistrationApiBase(): string {
  return getApiBaseUrl().replace(/\/$/, '');
}
