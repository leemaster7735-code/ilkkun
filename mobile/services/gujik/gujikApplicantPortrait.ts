import { UserRole } from '../../types';
import { resolveBackendMediaUrl } from '../api/mediaUrl';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

/** 구인 MH — 신청자가 기업(구직 글 신청 등)인지 */
export function isRecruitCorpMatchApplicant(
  row: Record<string, unknown> | null | undefined,
  originRow?: Record<string, unknown> | null,
): boolean {
  if (!row) return false;
  const reqRole = String(
    (row as any).matchRequesterRole || (row as any).matchedPartner?.role || '',
  ).trim();
  if (reqRole === UserRole.EMPLOYER) return true;
  const roleLower = reqRole.toLowerCase();
  if (roleLower.includes('employ') || reqRole === '기업회원') return true;
  const origin = originRow || row;
  return String((origin as any).type || '').trim() === 'seeker';
}

/**
 * 매칭내역(MH) 행에서 신청자 초상 URL — 개인 신청자는 원글 매장 사진을 쓰지 않음.
 */
export function resolveRecruitApplicantPortraitUrl(
  mhRow: Record<string, unknown> | null | undefined,
  originRow?: Record<string, unknown> | null,
): string {
  if (!mhRow) return '';
  const corp = isRecruitCorpMatchApplicant(mhRow, originRow);
  const r = mhRow as Record<string, any>;
  const raw = corp
    ? pickStr(
        r.matchRequesterPhotoUrl,
        r.matchedPartner?.image,
        r.image,
        r.storeMainPhoto,
        r.sellerStorePhoto,
      )
    : pickStr(
        r.matchRequesterPhotoUrl,
        r.matchedPartner?.image,
        r.image,
        r.idPhoto,
        r.profilePhoto,
        r.profilePhotoUrl,
        r.profileImageUrl,
      );
  return resolveBackendMediaUrl(raw) || raw;
}

/** MH 저장·전송 시 원글(구인 posting) 매장 이미지 필드 제거 — 개인 신청자 카드 오염 방지 */
export function stripOriginListingMediaForPersonalApplicantMh(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...row };
  delete (next as any).storeMainPhoto;
  delete (next as any).storeExtraPhotos;
  delete (next as any).storeExtraPhotoNotes;
  delete (next as any).sellerStorePhoto;
  delete (next as any).mainPhotoNote;
  delete (next as any).storeDeliveryNote;
  return next;
}
