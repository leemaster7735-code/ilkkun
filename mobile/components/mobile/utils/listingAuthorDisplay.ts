/**
 * 목록·매칭모달·상세에서 동일한 「등록자」 표시용 필드 해석.
 * PC 관리자·Spring Job API가 아래 별칭으로 내려주면 모바일에서 자동 반영됩니다.
 */

function ageFromIsoBirth(ymd: string): number | undefined {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return undefined;
  const birth = new Date(y, mo, d);
  if (Number.isNaN(birth.getTime())) return undefined;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const md = today.getMonth() - birth.getMonth();
  if (md < 0 || (md === 0 && today.getDate() < birth.getDate())) age--;
  if (age < 0 || age > 130) return undefined;
  return age;
}

/** 구직·구인 카드 평점 (서버 필드 별칭 통합) */
export function parseJobListingRating(raw: Record<string, unknown>): number | undefined {
  const keys = ['authorRating', 'rating', 'averageRating', 'avgRating', 'ratingAvg', 'reviewAverage'];
  for (const k of keys) {
    const v = raw[k];
    if (v == null || v === '') continue;
    const n = typeof v === 'number' ? v : Number.parseFloat(String(v).trim());
    if (Number.isFinite(n) && n >= 0 && n <= 5.01) return Math.round(n * 10) / 10;
  }
  return undefined;
}

/** 목록·칩 공통 — 별 옆 점수 텍스트 (없으면 0.0) */
export function formatJobListingRatingScore(raw: Record<string, unknown>): string {
  const parsed = parseJobListingRating(raw);
  const score = parsed != null && Number.isFinite(parsed) ? Math.min(5, Math.max(0, parsed)) : 0;
  return score.toFixed(1);
}

/** 가입 시 나이 또는 생년월일 기반 만 나이 */
export function resolveJobListingAge(raw: Record<string, unknown>): number | undefined {
  const ageRaw = raw.age ?? raw.registrantAge ?? raw.seekerAge;
  let age =
    typeof ageRaw === 'number'
      ? ageRaw
      : ageRaw != null && String(ageRaw).trim() !== ''
        ? Number.parseInt(String(ageRaw), 10)
        : NaN;
  if (Number.isFinite(age)) return age;
  const birthLine = String(
    raw.birthDate ?? raw.dateOfBirth ?? raw.birthday ?? raw.authorBirthDate ?? '',
  ).trim();
  if (birthLine) {
    const a = ageFromIsoBirth(birthLine);
    if (a != null) return a;
  }
  return undefined;
}

export function registrantSkillLabel(job: Record<string, unknown>): string {
  const s = job.skill ?? job.skillLevel ?? job.skillText ?? job.proficiency;
  const t = String(s ?? '').trim();
  return t;
}

export function registrantDisplayName(job: Record<string, unknown>): string {
  const typ = String(job.type || '');
  const isEmployerAuthor =
    String(job.authorAccountType || '')
      .toUpperCase()
      .includes('EMPLOY') || typ === 'posting';
  if (isEmployerAuthor && typ !== 'seeker') {
    return String(job.storeName || job.businessName || job.tradeName || job.name || '').trim();
  }
  if (typ === 'seeker') {
    const emp =
      String(job.authorAccountType || '')
        .toUpperCase()
        .includes('EMPLOY') ||
      !!(job.storeName || job.tradeName || job.businessName);
    if (emp) {
      return String(job.tradeName || job.storeName || job.businessName || job.name || '').trim();
    }
    return String(job.name || '').trim();
  }
  return String(job.name || '').trim();
}

/** 목록 썸네일과 동일 우선순위 */
export function registrantPrimaryPhoto(job: Record<string, unknown>): string {
  const typ = String(job.type || '');
  const employerish =
    typ === 'posting' ||
    String(job.authorAccountType || '')
      .toUpperCase()
      .includes('EMPLOY');
  if (employerish) {
    return String(job.storeMainPhoto || job.sellerStorePhoto || job.image || '').trim();
  }
  return String(job.image || '').trim();
}

/**
 * 회원번호 원본 추출 — PC 관리자 전체회원관리·Spring Job API 가 내려주는 모든 별칭을 흡수합니다.
 * - 첫 비어있지 않은 값을 그대로 반환(포맷 변환은 호출자가 수행).
 * - 모바일이 직접 등록한 글은 `handleRegisterJob` 에서 `auth.user.memberNo` 를 항상 채워줍니다.
 */
export function registrantMemberNoRaw(job: Record<string, unknown>): string | undefined {
  const profile = (job.profile && typeof job.profile === 'object' ? job.profile : {}) as Record<
    string,
    unknown
  >;
  const author = (job.author && typeof job.author === 'object' ? job.author : {}) as Record<
    string,
    unknown
  >;
  const candidates: unknown[] = [
    job.memberNo,
    job.authorMemberNo,
    job.sellerMemberNo,
    job.employerMemberNo,
    job.enterpriseMemberNo,
    job.personalMemberNo,
    job.memberNumber,
    job.authorMemberNumber,
    job.userMemberNo,
    profile.memberNo,
    profile.memberNumber,
    author.memberNo,
    author.memberNumber,
  ];
  for (const v of candidates) {
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return undefined;
}

/** 구인·일당·아르바이트 등록글 — 기업(구인) 등록자 여부 (SSOT: @ilkkun/api) */
export { isRecruitEmployerAuthorListing } from '@ilkkun/api/contract/recruitUiCanonical';

/** 기업회원번호 원본 — UN- 접두·employer 필드 우선 */
export function registrantCompanyMemberNoRaw(
  job: Record<string, unknown> | null | undefined,
): string | undefined {
  if (!job || typeof job !== 'object') return undefined;
  const profile = (job.profile && typeof job.profile === 'object' ? job.profile : {}) as Record<
    string,
    unknown
  >;
  const author = (job.author && typeof job.author === 'object' ? job.author : {}) as Record<
    string,
    unknown
  >;
  const candidates: unknown[] = [
    job.employerMemberNo,
    job.enterpriseMemberNo,
    job.sellerMemberNo,
    job.authorMemberNo,
    job.memberNo,
    job.memberNumber,
    job.authorMemberNumber,
    profile.memberNo,
    profile.memberNumber,
    author.memberNo,
    author.memberNumber,
  ];
  let fallback: string | undefined;
  for (const v of candidates) {
    if (v == null) continue;
    const s = String(v).trim();
    if (!s) continue;
    if (s.toUpperCase().startsWith('UN-')) return s;
    if (!fallback) fallback = s;
  }
  return fallback;
}
