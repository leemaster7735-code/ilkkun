/**
 * 목록 글 신규 등록 시 공통 부여: 접수번호·접수 시각(ms)
 * 규칙: YYYYMMDD + 하이픈 + 숫자·대문자 6자(혼동 문자 제외)
 */
const RECEIPT_SUFFIX_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateListingReceiptNo(at: Date = new Date()): string {
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, '0');
  const d = String(at.getDate()).padStart(2, '0');
  const prefix = `${y}${m}${d}`;
  let suffix = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      suffix += RECEIPT_SUFFIX_ALPHABET[bytes[i]! % RECEIPT_SUFFIX_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      suffix += RECEIPT_SUFFIX_ALPHABET[Math.floor(Math.random() * RECEIPT_SUFFIX_ALPHABET.length)];
    }
  }
  return `${prefix}-${suffix}`;
}

/** 접수시간 — 년월일 시:분 */
export function formatListingReceivedKorean(ms: number): string {
  const t = Number(ms);
  if (!Number.isFinite(t) || t <= 0) return '—';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const mo = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}년 ${mo}월 ${day}일 ${h}:${mi}`;
}

/** 기업회원번호 표시 — DailyJobRegisterModal 과 동일 규칙 */
export function formatCompanyMemberNoForDisplay(value: string | number | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  if (raw.startsWith('UN-')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '—';
  return `UN-${digits.padStart(10, '0').slice(-10)}`;
}

function personalSignupAddressLine(profile: Record<string, unknown>): string {
  const main = String(profile.addressMain || '').trim();
  const det = String(profile.detailAddress || '').trim();
  if (main || det) return [main, det].filter(Boolean).join(' ').trim();
  const legacy = String(profile.address || '')
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  if (legacy) return legacy;
  const biz = profile.business as { address?: string } | undefined;
  return String(biz?.address || '').trim();
}

function employerSignupAddressLine(profile: Record<string, unknown>): string {
  const biz = profile.business as { address?: string } | undefined;
  const bizAddr = String(biz?.address || '').trim();
  if (bizAddr) return bizAddr;
  const busMain = String(profile.businessAddressMain || '').trim();
  const busDet = String(profile.businessDetailAddress || '').trim();
  if (busMain || busDet) return [busMain, busDet].filter(Boolean).join(' ').trim();
  return personalSignupAddressLine(profile);
}

/** accounts.role / profile.role 힌트 — 개인은 가입 주소, 기업은 사업장 우선 */
export function isEmployerSignupProfile(
  profile: Record<string, unknown>,
  roleHint?: string,
): boolean {
  if (roleHint) {
    const r = String(roleHint).trim().toUpperCase();
    if (r === 'EMPLOYER' || r === 'CORPORATE') return true;
    if (r === 'WORKER' || r === 'PERSONAL') return false;
  }
  const role = String(profile.role || profile.accountType || '').trim().toUpperCase();
  if (role === 'EMPLOYER' || role === 'CORPORATE' || role === '기업' || role === '기업회원') {
    return true;
  }
  if (role === 'WORKER' || role === 'PERSONAL' || role === '개인' || role === '개인회원') {
    return false;
  }
  const hasBiz = Boolean(
    String((profile.business as { address?: string } | undefined)?.address || '').trim() ||
      profile.businessAddressMain ||
      profile.businessDetailAddress,
  );
  const hasPersonal = Boolean(profile.addressMain || profile.detailAddress);
  if (hasPersonal && !hasBiz) return false;
  if (hasBiz && !hasPersonal) return true;
  return hasBiz;
}

/** 가입 시 저장된 주소 한 줄 — 개인: addressMain+detail, 기업: 사업장 우선 */
export function buildSignupRegisteredAddressLine(
  profile: Record<string, unknown> | null | undefined,
  roleHint?: string,
): string {
  if (!profile || typeof profile !== 'object') return '';
  return isEmployerSignupProfile(profile, roleHint)
    ? employerSignupAddressLine(profile)
    : personalSignupAddressLine(profile);
}
