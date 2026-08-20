import { AdminGrade } from '../types';
import { findAccessPermissionByLoginId } from './admin/adminAccessPermissionStore';
import { verifyAccessLoginPassword } from './admin/accessPasswordVerify';
import { ADMIN_DOMAIN_2FA_PHONE_DIGITS } from './admin/adminLoginTwoFactor';

/** PC 관리자 세션 정리용(저장은 하지 않음) — 모바일 토큰과 혼동 방지 */
const SESSION_KEY = 'ilkkun_pc_admin_session_v1';
const SESSION_KEY_LEGACY = 'ilkkun_admin_session_v1';

export interface AdminSession {
  adminId: string;
  /** A등급: 메뉴·권한 최상위(모든 관리 기능) */
  grade: AdminGrade;
}

function parseStoredSession(raw: string | null): AdminSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AdminSession;
    const adminId = String(parsed?.adminId ?? '').trim();
    if (!adminId) return null;
    const grade = parsed?.grade;
    if (grade !== AdminGrade.A && grade !== AdminGrade.B && grade !== AdminGrade.C) return null;
    return { adminId, grade };
  } catch {
    return null;
  }
}

/** 새로고침 후에도 로그인 유지 — `#/login`·로그아웃 시에만 제거 */
export function loadAdminSession(): AdminSession | null {
  try {
    const current = parseStoredSession(localStorage.getItem(SESSION_KEY));
    if (current) return current;
    const legacy = parseStoredSession(localStorage.getItem(SESSION_KEY_LEGACY));
    if (legacy) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(legacy));
      localStorage.removeItem(SESSION_KEY_LEGACY);
      return legacy;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveAdminSession(s: AdminSession): void {
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ adminId: s.adminId.trim(), grade: s.grade }),
    );
    localStorage.removeItem(SESSION_KEY_LEGACY);
  } catch {
    /* ignore */
  }
}

export function clearAdminSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY_LEGACY);
  } catch {
    /* ignore */
  }
}

/**
 * 아이디·비밀번호 검증만 수행. 성공 시 OTP를 보낼 휴대폰 번호(숫자만)를 함께 반환.
 * - `admin2` / `admin2` : 최상위 — OTP는 지정 번호(도메인 2FA와 동일 번호 사용).
 * - 접속 권한 등록표에 있는 아이디: 해당 행의 비밀번호·핸드폰으로 OTP.
 */
export function verifyAdminCredentials(
  loginId: string,
  password: string,
): { session: AdminSession; otpPhoneDigits: string } | null {
  const u = loginId.trim().toLowerCase();
  const p = password.trim();
  if (u === 'admin2' && p === 'admin2') {
    return { session: { adminId: 'admin2', grade: AdminGrade.A }, otpPhoneDigits: ADMIN_DOMAIN_2FA_PHONE_DIGITS };
  }
  const row = findAccessPermissionByLoginId(loginId);
  if (!row || !verifyAccessLoginPassword(p, row.loginPassword)) return null;
  const phone = String(row.phone || '').replace(/\D/g, '');
  if (phone.length < 10) return null;
  return {
    session: { adminId: row.loginId.trim(), grade: row.grade ?? AdminGrade.B },
    otpPhoneDigits: phone,
  };
}
