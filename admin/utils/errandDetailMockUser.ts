/**
 * 심부름 관리자 상세 — `LiveMatchSignupMirrorColumn` 재사용을 위한 MockUser 매핑.
 */
import type { MockUser } from '../components/admin/types';
import { errandAuthorLoginId, errandAuthorMemberNo, errandRegistrantDisplayName, errandTitleLine } from './errandAdmin';

function str(v: unknown): string {
  return v != null ? String(v).trim() : '';
}

function numRating(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : Number(v);
  if (Number.isFinite(n) && n > 0 && n <= 5) return n;
  return undefined;
}

function splitEmail(email: string): { local?: string; domain?: string } {
  const e = email.trim();
  if (!e.includes('@')) return {};
  const [local, ...rest] = e.split('@');
  const domain = rest.join('@');
  if (!local || !domain) return {};
  return { local, domain };
}

function originLooksEmployer(o: Record<string, unknown>): boolean {
  if (str((o as { storeName?: unknown }).storeName)) return true;
  if (str((o as { businessName?: unknown }).businessName)) return true;
  if (str((o as { tradeName?: unknown }).tradeName)) return true;
  const t = str((o as { type?: unknown }).type).toLowerCase();
  if (t === 'employer' || t === 'enterprise' || t === 'seller') return true;
  return false;
}

function applicantLooksEmployer(m: Record<string, unknown>): boolean {
  const role = str((m as { matchRequesterRole?: unknown }).matchRequesterRole).toLowerCase();
  if (role.includes('기업') || role.includes('employer')) return true;
  return false;
}

export function errandOriginToMockUser(origin: Record<string, unknown>): MockUser {
  const o = origin;
  const employer = originLooksEmployer(o);
  const title = errandTitleLine(o);
  const name = errandRegistrantDisplayName(o) || '—';
  const phone = str(
    (o as { authorPhone?: unknown }).authorPhone ||
      (o as { registrantPhone?: unknown }).registrantPhone ||
      (o as { registrantStorePhone?: unknown }).registrantStorePhone ||
      (o as { phone?: unknown }).phone,
  );
  const address = str(
    (o as { authorAddress?: unknown }).authorAddress ||
      (o as { registrantSignupAddress?: unknown }).registrantSignupAddress ||
      (o as { address?: unknown }).address,
  );
  const detailAddress = str((o as { authorAddressDetail?: unknown }).authorAddressDetail);
  const emailRaw = str(
    (o as { authorEmail?: unknown }).authorEmail || (o as { registrantEmail?: unknown }).registrantEmail,
  );
  const emailParts = splitEmail(emailRaw.includes('@') ? emailRaw : '');
  const tradeName = str(
    (o as { storeName?: unknown }).storeName ||
      (o as { businessName?: unknown }).businessName ||
      (o as { tradeName?: unknown }).tradeName,
  );
  const profile = str(
    (o as { storeMainPhoto?: unknown }).storeMainPhoto ||
      (o as { image?: unknown }).image ||
      (o as { profilePhoto?: unknown }).profilePhoto,
  );
  const bizNo = str(
    (o as { businessRegistrationNumber?: unknown }).businessRegistrationNumber ||
      (o as { bizRegNo?: unknown }).bizRegNo,
  );
  const bizPhone = str((o as { storePhone?: unknown }).storePhone) || phone;

  const rating =
    numRating((o as { averageRating?: unknown }).averageRating) ??
    numRating((o as { authorAverageRating?: unknown }).authorAverageRating);

  const base: MockUser = {
    status: 'Active',
    category: title || str((o as { category?: unknown }).category) || '심부름',
    loc: address,
    image: profile,
    name: name || '—',
    phone: phone || '—',
    address: address || '—',
    id: errandAuthorLoginId(o) || str(o.id) || '—',
    memberNo: errandAuthorMemberNo(o) || undefined,
    role: employer ? 'Employer' : 'Worker',
    date: '',
    color: '',
    introduction: str((o as { introduction?: unknown }).introduction),
    tradeName: tradeName || undefined,
    detailAddress: detailAddress || undefined,
    emailLocal: emailParts.local,
    emailDomain: emailParts.domain,
    rating,
    images: employer
      ? {
          businessReg: profile || undefined,
          storePhoto: str((o as { storeInteriorPhoto?: unknown }).storeInteriorPhoto) || profile || undefined,
          profile: profile || undefined,
        }
      : {
          profile: profile || undefined,
        },
  };

  if (employer) {
    base.business = {
      number: bizNo || '—',
      name: tradeName || name || '—',
      address: address || str((o as { businessAddressMain?: unknown }).businessAddressMain) || '—',
      phone: bizPhone || '—',
    };
    base.businessAddressMain = str((o as { businessAddressMain?: unknown }).businessAddressMain) || undefined;
    base.businessDetailAddress = str((o as { businessDetailAddress?: unknown }).businessDetailAddress) || undefined;
  } else {
    base.certificate1 = str((o as { certificate1?: unknown }).certificate1) || undefined;
    base.certificate2 = str((o as { certificate2?: unknown }).certificate2) || undefined;
  }

  return base;
}

export function errandMhToMockUser(mh: Record<string, unknown>): MockUser {
  const m = mh;
  const employer = applicantLooksEmployer(m);
  const partner = (m as { matchedPartner?: { name?: string; phone?: string } }).matchedPartner;
  const name =
    str((m as { matchRequesterName?: unknown }).matchRequesterName) || str(partner?.name) || '—';
  const phone = str((m as { matchRequesterPhone?: unknown }).matchRequesterPhone) || str(partner?.phone) || '—';
  const address = str((m as { matchRequesterAddress?: unknown }).matchRequesterAddress);
  const emailRaw = str((m as { matchRequesterEmail?: unknown }).matchRequesterEmail);
  const emailParts = splitEmail(emailRaw.includes('@') ? emailRaw : '');
  const photo = str((m as { matchRequesterPhotoUrl?: unknown }).matchRequesterPhotoUrl);
  const loginId = str((m as { matchRequesterUserId?: unknown }).matchRequesterUserId);
  const memberNo = str((m as { matchRequesterMemberNo?: unknown }).matchRequesterMemberNo);
  const intro = str((m as { matchRequesterIntroduction?: unknown }).matchRequesterIntroduction);
  const rating =
    numRating((m as { matchRequesterAverageRating?: unknown }).matchRequesterAverageRating) ??
    numRating((m as { requesterAverageRating?: unknown }).requesterAverageRating);

  const base: MockUser = {
    status: 'Active',
    category: str((m as { matchRequesterCategory?: unknown }).matchRequesterCategory) || '심부름 신청',
    loc: address,
    image: photo,
    name,
    phone: phone || '—',
    address: address || '—',
    id: loginId || str((m as { id?: unknown }).id) || '—',
    memberNo: memberNo || undefined,
    role: employer ? 'Employer' : 'Worker',
    date: '',
    color: '',
    introduction: intro || undefined,
    emailLocal: emailParts.local,
    emailDomain: emailParts.domain,
    rating,
    images: employer
      ? { profile: photo || undefined, businessReg: photo || undefined }
      : { profile: photo || undefined },
  };

  if (employer) {
    base.tradeName = str((m as { matchRequesterTradeName?: unknown }).matchRequesterTradeName) || name;
    base.business = {
      number: str((m as { matchRequesterBizNo?: unknown }).matchRequesterBizNo) || '—',
      name: base.tradeName || name,
      address: address || '—',
      phone: phone || '—',
    };
  } else {
    base.certificate1 = str((m as { matchRequesterCertificate1?: unknown }).matchRequesterCertificate1) || undefined;
    base.certificate2 = str((m as { matchRequesterCertificate2?: unknown }).matchRequesterCertificate2) || undefined;
  }

  return base;
}
