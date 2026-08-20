import type { UserRegistrationData } from '../../../types';
import { SIGNUP_JOB_CATEGORIES } from '../data/signupFormDisplay';

export function formatSignupEmailPreview(u: UserRegistrationData): string {
  const local = (u.emailLocal ?? '').trim();
  if (!local) return '—';
  const domain = (u.emailDomain || 'naver.com').trim();
  return `${local}@${domain}`;
}

/** 모바일 가입 시 첨부된 이미지 URL 개수 */
export function countSubmittedSignupImages(images?: UserRegistrationData['images']): number {
  if (!images) return 0;
  return Object.values(images).filter((v) => typeof v === 'string' && (v as string).trim().length > 0).length;
}

export function jobCategoryLabel(category?: string): string {
  if (!category) return '—';
  return SIGNUP_JOB_CATEGORIES.find((j) => j.value === category)?.label ?? category;
}

/**
 * 개인회원번호 표시 — 모바일 `formatPersonalMemberNoDisplay` 와 동일 규칙 (`IL-` + 8자리).
 * 빈값이면 `IL-00000000` 자리표시자를 반환합니다.
 */
export function formatPersonalMemberNoDisplay(value: string | number | undefined | null): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'IL-00000000';
  if (raw.startsWith('IL-') || raw.startsWith('UN-')) return raw;
  const digits = raw.replace(/\D/g, '');
  return `IL-${digits.padStart(8, '0').slice(-8)}`;
}

/**
 * 기업회원번호 표시 — 모바일 `formatCompanyMemberNoForDisplay` 와 동일 규칙 (`UN-` + 10자리).
 * 빈값이면 `UN-0000000000` 자리표시자를 반환합니다.
 */
export function formatCompanyMemberNoDisplay(value: string | number | undefined | null): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'UN-0000000000';
  if (raw.startsWith('UN-') || raw.startsWith('IL-')) return raw;
  const digits = raw.replace(/\D/g, '');
  return `UN-${digits.padStart(10, '0').slice(-10)}`;
}

/** 역할(개인=Worker / 기업=Employer) 기준 회원번호 라벨·표시값 */
export function memberNoBadgeForUser(user: UserRegistrationData): {
  label: '개인회원' | '기업회원';
  value: string;
  isWorker: boolean;
} {
  const isWorker = user.role === 'Worker';
  const value = isWorker
    ? formatPersonalMemberNoDisplay(user.memberNo)
    : formatCompanyMemberNoDisplay(user.memberNo);
  return { label: isWorker ? '개인회원' : '기업회원', value, isWorker };
}
