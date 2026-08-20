/**
 * PC 관리자 로그인 — 도메인·OTP 검증은 Node `/api/admin/pc-2fa/*` 단일 경로만 사용합니다.
 * 이 모듈은 로그아웃·세션 초기화 시 남은 sessionStorage 키 정리와 상수만 제공합니다.
 */

const DOMAIN_SESSION_KEY = 'ilkkun_admin_domain_2fa_ok_v1';
const OTP_DOMAIN_KEY = 'ilkkun_admin_otp_challenge_domain_v1';
const OTP_LOGIN_KEY = 'ilkkun_admin_otp_challenge_login_v1';

/** 지정 관리자 도메인 2FA 수신 번호(숫자만) */
export const ADMIN_DOMAIN_2FA_PHONE_DIGITS = '01077356899';

export const ADMIN_DOMAIN_2FA_PHONE_LABEL = '010-7735-6899';

export function clearDomainTwoFactor(): void {
  sessionStorage.removeItem(DOMAIN_SESSION_KEY);
  sessionStorage.removeItem(OTP_DOMAIN_KEY);
}

export function clearLoginOtpChallenge(): void {
  sessionStorage.removeItem(OTP_LOGIN_KEY);
}
