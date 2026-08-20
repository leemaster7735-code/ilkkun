/**
 * 회원가입·내정보 수정 데이터 로컬 저장 (데모). 서버 연동 시 API로 교체.
 */
import type { UserRegistrationData } from '../../types';

export type MemberProfile = UserRegistrationData & {
  /** 데모/로컬: 로그인 검증용 (서버 연동 시 제거) */
  accountPassword?: string;
  emailLocal?: string;
  emailDomain?: string;
  /** 휴대폰 본인인증 통신사 (변경 시 저장) */
  phoneCarrier?: string;
  registrationNumberFront?: string;
  registrationNumberBack?: string;
  age?: string;
  jobCategory?: string;
  isForeigner?: boolean;
  /** 주소(지번/도로명) 본문 — 상세와 분리 */
  addressMain?: string;
  detailAddress?: string;
  business?: {
    number: string;
    name: string;
    address: string;
    phone: string;
  };
  businessAddressMain?: string;
  businessDetailAddress?: string;
};

/** 모바일 일반 회원 프로필 — PC 관리자(관리자등록) 저장소와 분리 */
const profileKey = (loginId: string) => `ilkkun_mobile_member_profile_${loginId}`;
const PROFILE_PREFIX = 'ilkkun_mobile_member_profile_';
/** 구버전 키 (자동 마이그레이션 후 제거) */
const LEGACY_PROFILE_PREFIX = 'ilkkun_member_profile_';

export const CURRENT_LOGIN_ID_KEY = 'ilkkun_mobile_current_login_id';
const LEGACY_CURRENT_LOGIN_ID_KEY = 'ilkkun_current_login_id';

function normalizeLoginIdForKey(loginId: string): string {
  return String(loginId || '').trim().toLowerCase();
}

export function loadMemberProfile(loginId: string): MemberProfile | null {
  if (typeof window === 'undefined' || !loginId) return null;
  try {
    // 기존 키(원본 대소문자)로 먼저 조회하고,
    // 없으면 소문자 키로 한번 더 조회합니다. (ID 대소문자 불일치 대비)
    const tryParse = (raw: string | null): MemberProfile | null => {
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as MemberProfile;
        if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string') return null;
        return parsed;
      } catch {
        return null;
      }
    };

    const raw0 = window.localStorage.getItem(profileKey(loginId));
    let hit = tryParse(raw0);
    if (hit) return hit;

    const normalizedKey = normalizeLoginIdForKey(loginId);
    const rawNorm = normalizedKey ? window.localStorage.getItem(profileKey(normalizedKey)) : null;
    hit = tryParse(rawNorm);
    if (hit) return hit;

    // 구버전 ilkkun_member_profile_* 마이그레이션
    const legacyKey = `${LEGACY_PROFILE_PREFIX}${loginId}`;
    const legacyNorm = normalizedKey ? `${LEGACY_PROFILE_PREFIX}${normalizedKey}` : '';
    for (const lk of [legacyKey, legacyNorm].filter(Boolean)) {
      const legacyRaw = window.localStorage.getItem(lk);
      hit = tryParse(legacyRaw);
      if (hit) {
        saveMemberProfile(loginId, hit);
        window.localStorage.removeItem(lk);
        return hit;
      }
    }

    if (!normalizedKey) return null;

    const prefixes = [PROFILE_PREFIX, LEGACY_PROFILE_PREFIX];
    for (const prefix of prefixes) {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      for (const k of keys) {
        const suffix = k.slice(prefix.length);
        if (suffix && normalizeLoginIdForKey(suffix) === normalizedKey) {
          const candidate = window.localStorage.getItem(k);
          hit = tryParse(candidate);
          if (hit) {
            if (prefix === LEGACY_PROFILE_PREFIX) {
              saveMemberProfile(loginId, hit);
              window.localStorage.removeItem(k);
            }
            return hit;
          }
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** 로컬 저장 시 주민번호 필드는 저장하지 않고, 휴대폰은 마스킹만 저장합니다. */
function maskPhoneDigitsForLocalStorage(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length === 11) return `${d.slice(0, 3)}-****-${d.slice(-4)}`;
  if (d.length === 10 && d.startsWith('10')) return `0${d.slice(0, 2)}-****-${d.slice(-4)}`;
  if (d.length >= 9) return `${d.slice(0, 3)}-****-${d.slice(-4)}`;
  return phone;
}

function scrubSensitiveForLocalStorage(profile: MemberProfile): MemberProfile {
  const out: MemberProfile = { ...profile };
  delete out.registrationNumberFront;
  delete out.registrationNumberBack;
  const ph = String(out.phone || '').replace(/\D/g, '');
  if (ph.length >= 8) out.phone = maskPhoneDigitsForLocalStorage(String(out.phone || ''));
  if (out.business && typeof out.business.phone === 'string') {
    const bp = out.business.phone.replace(/\D/g, '');
    if (bp.length >= 8) {
      out.business = { ...out.business, phone: maskPhoneDigitsForLocalStorage(out.business.phone) };
    }
  }
  return out;
}

export function saveMemberProfile(loginId: string, profile: MemberProfile): void {
  if (typeof window === 'undefined' || !loginId) return;
  try {
    // 원본 키 + 소문자 키 둘 다 저장합니다. (기존 데이터 호환 + 대소문자 불일치 대비)
    const rawKey = profileKey(loginId);
    const normalized = normalizeLoginIdForKey(loginId);
    const normalizedKey = normalized ? profileKey(normalized) : '';

    const payload = JSON.stringify(scrubSensitiveForLocalStorage({ ...profile, id: loginId }));
    window.localStorage.setItem(rawKey, payload);
    if (normalizedKey && normalizedKey !== rawKey) {
      window.localStorage.setItem(normalizedKey, payload);
    }
    // 구버전 회원 프로필 키 제거 (PC 관리자 키와 혼동 방지)
    window.localStorage.removeItem(`${LEGACY_PROFILE_PREFIX}${loginId}`);
    if (normalized && `${LEGACY_PROFILE_PREFIX}${loginId}` !== `${LEGACY_PROFILE_PREFIX}${normalized}`) {
      window.localStorage.removeItem(`${LEGACY_PROFILE_PREFIX}${normalized}`);
    }
    window.dispatchEvent(new CustomEvent('ilkkun-member-profile'));
  } catch {
    /* quota */
  }
}

export function readCurrentLoginId(): string {
  if (typeof window === 'undefined') return '';
  const v = window.localStorage.getItem(CURRENT_LOGIN_ID_KEY);
  if (v) return v;
  const legacy = window.localStorage.getItem(LEGACY_CURRENT_LOGIN_ID_KEY);
  if (legacy) {
    window.localStorage.setItem(CURRENT_LOGIN_ID_KEY, legacy);
    window.localStorage.removeItem(LEGACY_CURRENT_LOGIN_ID_KEY);
    return legacy;
  }
  return '';
}

export function writeCurrentLoginId(loginId: string): void {
  if (typeof window === 'undefined') return;
  if (loginId) {
    window.localStorage.setItem(CURRENT_LOGIN_ID_KEY, loginId);
    window.localStorage.removeItem(LEGACY_CURRENT_LOGIN_ID_KEY);
  } else {
    window.localStorage.removeItem(CURRENT_LOGIN_ID_KEY);
    window.localStorage.removeItem(LEGACY_CURRENT_LOGIN_ID_KEY);
  }
}

export function clearCurrentLoginId(): void {
  writeCurrentLoginId('');
}

const PLACEHOLDER_IMG = 'https://images.unsplash.com/photo-1560472354-b33ff0c44a43?w=800&h=600&fit=crop&q=80';
const PLACEHOLDER_PROFILE = 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=400&fit=crop&q=80';
const PLACEHOLDER_STORE = 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800&h=600&fit=crop&q=80';

/** 로컬 데모 계정 admin1(기업회원) — 필수 항목 채운 샘플 */
export function createAdmin1EmployerSeed(displayName: string): MemberProfile {
  const memberNo = 'UN-20260328-7654321';
  const businessMain = '서울특별시 강남구 역삼동 테헤란로 427';
  const businessDetail = '일꾼타워 3층 (사업장)';
  const homeMain = '서울특별시 강남구 역삼동 테헤란로 100';
  const homeDetail = '팁스타운 12층 1201호';
  return {
    id: 'admin1',
    accountPassword: 'admin1',
    memberNo,
    name: displayName || '일꾼상사',
    phone: '010-2345-6789',
    role: 'Employer',
    address: `${homeMain} ${homeDetail}`.trim(),
    date: new Date().toISOString(),
    status: 'Active',
    color: 'purple',
    introduction:
      '일꾼상사는 건설·현장 인력 매칭에 특화된 데모 기업회원입니다. 안전·품질·약속을 우선합니다.',
    geo: { lat: 37.5012, lng: 127.0396, source: 'naver' },
    emailLocal: 'admin1',
    emailDomain: 'naver.com',
    registrationNumberFront: '801231',
    registrationNumberBack: '1',
    age: '45',
    isForeigner: false,
    jobCategory: 'construction',
    addressMain: homeMain,
    detailAddress: homeDetail,
    business: {
      number: '123-45-67890',
      name: '일꾼건설 주식회사',
      address: `${businessMain} ${businessDetail}`.trim(),
      phone: '02-3456-7890',
    },
    businessAddressMain: businessMain,
    businessDetailAddress: businessDetail,
    images: {
      profile: PLACEHOLDER_PROFILE,
      businessReg: PLACEHOLDER_IMG,
      storePhoto: PLACEHOLDER_STORE,
    },
  };
}

function overlayNonEmpty<T extends Record<string, unknown>>(base: T, over: Partial<T> | null | undefined): T {
  if (!over) return base;
  const out = { ...base };
  for (const k of Object.keys(over) as (keyof T)[]) {
    const v = over[k];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && !String(v).trim()) continue;
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      out[k] = overlayNonEmpty(
        ((base[k] as object) || {}) as Record<string, unknown>,
        v as Record<string, unknown>,
      ) as T[keyof T];
    } else {
      out[k] = v as T[keyof T];
    }
  }
  return out;
}

/** admin1 기업 데모: 저장값이 있으면 비어 있지 않은 필드만 유지하고 나머지는 시드로 채움 */
export function resolveAdmin1EmployerProfile(stored: MemberProfile | null, displayName: string): MemberProfile {
  const seed = createAdmin1EmployerSeed(displayName);
  if (!stored) return seed;
  const merged = overlayNonEmpty(
    seed as unknown as Record<string, unknown>,
    stored as unknown as Record<string, unknown>,
  );
  const img: NonNullable<MemberProfile['images']> = { ...seed.images };
  for (const [k, v] of Object.entries(stored.images || {})) {
    if (typeof v === 'string' && v.trim()) (img as Record<string, string>)[k] = v;
  }
  merged.images = img;
  merged.id = 'admin1';
  return merged as unknown as MemberProfile;
}

export function formatCompanyMemberNoDisplay(value: string | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'UN-0000000000';
  if (raw.startsWith('UN-') || raw.startsWith('IL-')) return raw;
  const digits = raw.replace(/\D/g, '');
  return `UN-${digits.padStart(10, '0').slice(-10)}`;
}

/** 구직 카드·목록 — 개인회원관리번호 표시용 (IL-xxxxxxxx) */
export function formatPersonalMemberNoDisplay(value: string | number | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'IL-00000000';
  if (raw.startsWith('UN-') || raw.startsWith('IL-')) return raw;
  const digits = raw.replace(/\D/g, '');
  return `IL-${digits.padStart(8, '0').slice(-8)}`;
}
