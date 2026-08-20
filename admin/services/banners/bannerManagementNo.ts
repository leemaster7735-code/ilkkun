import type { Banner } from '../../types';

/** YYYYMMDD — 등록일(시작일) 기준, 없으면 오늘 */
const ALPHANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const BANNER_MANAGEMENT_NO_PATTERN = /^\d{8}-[A-Z0-9]{7}$/;

export function ymdFromIsoDate(iso?: string): string {
  const raw = String(iso ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10).replace(/-/g, '');
  }
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function randomAlphanumeric7(): string {
  let out = '';
  for (let i = 0; i < 7; i++) {
    const idx = Math.floor(Math.random() * ALPHANUM.length);
    out += ALPHANUM[idx]!;
  }
  return out;
}

/** 기존 숫자 id → 동일 배너마다 항상 같은 7자리(마이그레이션용) */
function legacyIdToSuffix7(id: number): string {
  let n = Math.abs(Math.floor(id)) || 1;
  let out = '';
  for (let i = 0; i < 7; i++) {
    out += ALPHANUM[n % ALPHANUM.length]!;
    n = Math.floor(n / ALPHANUM.length) + (id + 1) * (i + 11);
  }
  return out;
}

/** 신규: 등록일 YYYYMMDD + '-' + 영문·숫자 7자리 */
export function generateBannerManagementNo(registrationDateIso?: string): string {
  const ymd = ymdFromIsoDate(registrationDateIso);
  return `${ymd}-${randomAlphanumeric7()}`;
}

export function isValidBannerManagementNo(raw: unknown): boolean {
  return typeof raw === 'string' && BANNER_MANAGEMENT_NO_PATTERN.test(raw.trim().toUpperCase());
}

export function managementNoFromLegacyBanner(b: Banner): string {
  const ymd = ymdFromIsoDate(b.startDate);
  return `${ymd}-${legacyIdToSuffix7(b.id)}`;
}

export function displayBannerManagementNo(b: Banner): string {
  const no = String(b.managementNo ?? '').trim().toUpperCase();
  if (isValidBannerManagementNo(no)) return no;
  return managementNoFromLegacyBanner(b);
}

/** 목록 로드·저장 전 — managementNo 없거나 형식 불일치 시 자동 부여 */
export function ensureAllBannersManagementNos(list: Banner[]): Banner[] {
  const used = new Set<string>();
  return list.map((b) => {
    let no = String(b.managementNo ?? '').trim().toUpperCase();
    if (!isValidBannerManagementNo(no)) {
      no = managementNoFromLegacyBanner(b);
    }
    while (used.has(no)) {
      no = generateBannerManagementNo(b.startDate);
    }
    used.add(no);
    return no === b.managementNo ? b : { ...b, managementNo: no };
  });
}
