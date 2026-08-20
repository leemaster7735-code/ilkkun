import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';

/** 모바일 모달에서 쓰는 최소 + 확장 필드 (백엔드 스펙에 맞게 mapMe에서 보강) */
export type MyUserInfo = {
  name: string;
  role: string;
  phone: string;
  id?: string;
  tradeName?: string;
  storeName?: string;
  businessName?: string;
  age?: number;
  address?: string;
  introduction?: string;
  /** `users/me`(Spring 또는 가입 레지스트리)에 내려오는 평균 평점(0–5); 없으면 undefined */
  rating?: number;
  image?: string;
  images?: Record<string, string>;
  memberNo?: string;
  storePhone?: string;
  /** 이메일 — 백엔드 제공 시 노출용 */
  email?: string;
  /** 노출 경력 텍스트(예: 3년) */
  career?: string;
  /** PC 전체회원관리·인증 배지 (`isPcAdminMemberVerified`) */
  accountStatus?: string;
  registrationStatus?: string;
  documentApproved?: boolean;
};

function birthYmdFromRrnFrontBack(front: unknown, back: unknown): string {
  const f = String(front ?? '').replace(/\D/g, '').slice(0, 6);
  const b0 = String(back ?? '').replace(/\D/g, '').charAt(0);
  if (f.length !== 6 || !b0) return '';
  const yy = parseInt(f.slice(0, 2), 10);
  const mm = f.slice(2, 4);
  const dd = f.slice(4, 6);
  let century = 1900;
  if (['3', '4', '7', '8'].includes(b0)) century = 2000;
  else if (['0', '9'].includes(b0)) century = 1800;
  const yyyy = century + yy;
  return `${yyyy}-${mm}-${dd}`;
}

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

/** 관리자·Spring에서 내려올 수 있는 증명사진 필드 통합 */
function pickProofPhotoUrl(
  u: Record<string, unknown>,
  p: Record<string, unknown>,
  imgs: Record<string, string> | undefined,
): string | undefined {
  const fromNested = imgs?.profile || imgs?.idPhoto || imgs?.certificate || imgs?.proofPhoto;
  const candidates = [
    fromNested,
    u.image,
    u.profileImageUrl,
    u.photoUrl,
    p.image,
    p.profileImageUrl,
    p.profilePhoto,
    p.profilePhotoUrl,
    p.photoUrl,
    p.idPhoto,
    p.proofPhoto,
    p.certificatePhoto,
  ];
  for (const c of candidates) {
    if (c != null && String(c).trim()) return String(c).trim();
  }
  return undefined;
}

function parseRatingField(v: unknown): number | undefined {
  if (v == null) return undefined;
  const n =
    typeof v === 'number'
      ? v
      : parseFloat(String(typeof v === 'string' ? v.trim() : v));
  if (!Number.isFinite(n) || n < 0 || n > 5.01) return undefined;
  return Math.round(n * 10) / 10;
}

function pickRatingFromProfile(u: Record<string, unknown>, p: Record<string, unknown>): number | undefined {
  const keys = ['averageRating', 'avgRating', 'ratingAvg', 'reviewAverage', 'starRating', 'score', 'rating'];
  for (const k of keys) {
    const fromU = parseRatingField(u[k]);
    if (fromU !== undefined) return fromU;
    const fromP = parseRatingField(p[k]);
    if (fromP !== undefined) return fromP;
  }
  return undefined;
}

function normalizeApiRole(roleRaw: unknown): string {
  const s = typeof roleRaw === 'string' ? roleRaw : String(roleRaw ?? '');
  const u = s.toUpperCase();
  if (u.includes('EMPLOY')) return 'EMPLOYER';
  if (u.includes('ADMIN')) return 'ADMIN';
  return 'WORKER';
}

function parseDocumentApprovedFlag(v: unknown): boolean | undefined {
  if (v === true || v === false) return v;
  if (v == null || v === '') return undefined;
  const s = String(v).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'y') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === 'n') return false;
  return undefined;
}

/**
 * PC 관리자 전체회원관리 승인 상태와 동일하게 인증 배지를 맞춥니다.
 * GET /me·구직/구인 목록 작성자에 accountStatus / registrationStatus / documentApproved(및 author* 별칭)가 오면 반영됩니다.
 * 필드가 전혀 없으면 레거시 호환으로 인증됨(true)으로 둡니다.
 */
export function isPcAdminMemberVerified(row: Record<string, unknown> | null | undefined): boolean {
  if (!row || typeof row !== 'object') return true;

  const profile =
    row.profile && typeof row.profile === 'object' && !Array.isArray(row.profile)
      ? (row.profile as Record<string, unknown>)
      : {};

  const doc =
    parseDocumentApprovedFlag(row.documentApproved) ??
    parseDocumentApprovedFlag(row.documentsApproved) ??
    parseDocumentApprovedFlag(row.documentVerified) ??
    parseDocumentApprovedFlag(row.authorDocumentApproved) ??
    parseDocumentApprovedFlag(row.authorDocumentsApproved) ??
    parseDocumentApprovedFlag(row.authorDocumentVerified) ??
    parseDocumentApprovedFlag(profile.documentApproved) ??
    parseDocumentApprovedFlag(profile.documentsApproved) ??
    parseDocumentApprovedFlag(profile.documentVerified);

  if (doc === false) return false;
  if (doc === true) return true;

  const acc = String(row.accountStatus ?? row.authorAccountStatus ?? profile.accountStatus ?? '').trim();
  const reg = String(
    row.registrationStatus ?? row.authorRegistrationStatus ?? profile.registrationStatus ?? '',
  ).trim();
  const blob = `${acc} ${reg}`.trim();

  if (!blob) return true;

  if (/대기|거절|보류|반려|미승인|중단|정지|거절됨|반려됨/i.test(blob)) return false;
  if (/PENDING|REJECT|HOLD|DENIED|SUSPEND|WAIT(ING)?|INACTIVE/i.test(blob)) return false;

  if (/승인|완료|정상|활성|인증|승인완료|검수완료/i.test(blob)) return true;
  if (/APPROVED|ACTIVE|VERIFIED|COMPLETE|NORMAL|\bOK\b|CONFIRM/i.test(blob)) return true;

  return false;
}

function mapMe(raw: unknown): MyUserInfo {
  const r = raw as Record<string, unknown>;
  const u = (r?.user ?? r?.data ?? r) as Record<string, unknown>;
  const p = (u?.profile && typeof u.profile === 'object' ? u.profile : {}) as Record<string, unknown>;
  const name = String(u?.name ?? p?.name ?? u?.username ?? u?.displayName ?? '').trim();
  const phone = String(u?.phone ?? u?.phoneNumber ?? u?.mobile ?? p?.phone ?? p?.phoneNumber ?? p?.mobile ?? '').trim();
  const role = normalizeApiRole(u?.role ?? u?.userRole ?? 'WORKER');
  const id = u?.id != null ? String(u.id) : undefined;

  const imgsRaw = (u?.images ?? p?.images) as Record<string, string> | undefined;
  const imgs: Record<string, string> =
    imgsRaw && typeof imgsRaw === 'object' && !Array.isArray(imgsRaw) ? { ...imgsRaw } : {};
  const proofPick = pickProofPhotoUrl(u, p, imgsRaw);
  if (proofPick && !imgs.profile) imgs.profile = proofPick;
  const imgFlat =
    proofPick ||
    ((u?.image ?? u?.profileImageUrl ?? p?.image ?? p?.profileImageUrl) != null
      ? String(u?.image ?? u?.profileImageUrl ?? p?.image ?? p?.profileImageUrl)
      : undefined);

  const ageRaw = u?.age ?? p?.age;
  let age =
    typeof ageRaw === 'number'
      ? ageRaw
      : ageRaw != null && String(ageRaw).trim() !== ''
        ? Number.parseInt(String(ageRaw), 10)
        : undefined;
  if (!Number.isFinite(age)) {
    const birthLine = String(u?.birthDate ?? p?.birthDate ?? u?.birthday ?? p?.birthday ?? u?.dateOfBirth ?? p?.dateOfBirth ?? '').trim();
    const fromIso = birthLine ? ageFromIsoBirth(birthLine) : undefined;
    const fromRrn = ageFromIsoBirth(
      birthYmdFromRrnFrontBack(
        u?.registrationNumberFront ?? p?.registrationNumberFront,
        u?.registrationNumberBack ?? p?.registrationNumberBack,
      ),
    );
    age = fromIso ?? fromRrn;
  }

  const addr =
    String(u?.address ?? p?.address ?? u?.location ?? p?.location ?? '').trim() ||
    [
      String(u?.addressMain ?? p?.addressMain ?? '').trim(),
      String(u?.detailAddress ?? p?.detailAddress ?? '').trim(),
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

  const rating = pickRatingFromProfile(u, p);
  const emailRaw = u?.email ?? p?.email ?? u?.contactEmail ?? p?.contactEmail;
  const email = emailRaw != null && String(emailRaw).trim() ? String(emailRaw).trim() : undefined;
  const careerRaw = u?.career ?? p?.career ?? u?.experience ?? p?.experience;
  const career =
    careerRaw != null && String(careerRaw).trim()
      ? String(careerRaw).trim().replace(/^경력\s*/u, '').trim()
      : undefined;

  const accountStatus =
    String(u?.accountStatus ?? p?.accountStatus ?? '').trim() || undefined;
  const registrationStatus =
    String(u?.registrationStatus ?? p?.registrationStatus ?? '').trim() || undefined;
  const documentApproved =
    parseDocumentApprovedFlag(u?.documentApproved) ??
    parseDocumentApprovedFlag(p?.documentApproved) ??
    parseDocumentApprovedFlag(u?.documentsApproved) ??
    parseDocumentApprovedFlag(p?.documentsApproved) ??
    parseDocumentApprovedFlag(u?.documentVerified) ??
    parseDocumentApprovedFlag(p?.documentVerified);

  return {
    name,
    role,
    phone,
    id,
    tradeName: String(u?.tradeName ?? p?.tradeName ?? '').trim() || undefined,
    storeName: (u?.storeName ?? p?.storeName ?? u?.companyName ?? p?.companyName) as string | undefined,
    businessName: (u?.businessName ?? p?.businessName ?? u?.companyName ?? p?.companyName) as string | undefined,
    age: Number.isFinite(age) ? age : undefined,
    address: addr || undefined,
    introduction: (u?.introduction ?? p?.introduction ?? u?.bio ?? p?.bio) as string | undefined,
    rating,
    email,
    career,
    image: imgFlat || (typeof imgs.profile === 'string' ? imgs.profile : undefined),
    images: Object.keys(imgs).length ? imgs : undefined,
    memberNo: (u?.memberNo ?? p?.memberNo ?? u?.memberNumber ?? p?.memberNumber) as string | undefined,
    storePhone: (u?.storePhone ??
      p?.storePhone ??
      u?.companyPhone ??
      p?.companyPhone ??
      (u?.business as Record<string, unknown>)?.phone ??
      (p?.business as Record<string, unknown>)?.phone) as
      | string
      | undefined,
    accountStatus,
    registrationStatus,
    ...(documentApproved !== undefined ? { documentApproved } : {}),
  };
}

export const usersRealRepo = {
  getMyInfo: async (): Promise<MyUserInfo> => {
    const raw = await httpClient(ENDPOINTS.USERS.ME, { method: 'GET' });
    return mapMe(raw);
  },
};
