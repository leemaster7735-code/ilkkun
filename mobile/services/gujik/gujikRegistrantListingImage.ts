/** 구직 메뉴 — 목록·상세 카드 등록자/매장 대표 이미지 */
import { resolveBackendMediaUrl } from '../api/mediaUrl';

const DEFAULT_JOB_IMAGE =
  'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&auto=format&fit=crop&q=80';

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (!s || isGujikListingPlaceholderImage(s)) continue;
    return s;
  }
  return '';
}

export function isGujikListingPlaceholderImage(url: unknown): boolean {
  const u = String(url ?? '').trim();
  if (!u) return true;
  if (u === DEFAULT_JOB_IMAGE) return true;
  if (u.includes('unsplash.com')) return true;
  if (u.includes('pravatar.cc')) return true;
  return false;
}

export function isGujikCorporateListingAuthor(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  const acct = String(row.authorAccountType || '').trim().toUpperCase();
  if (acct === 'CORPORATE' || acct === 'EMPLOYER' || acct.includes('EMPLOY') || acct === '기업') {
    return true;
  }
  if (acct === 'PERSONAL' || acct === 'WORKER') return false;
  return String(row.type || '').trim() !== 'seeker';
}

/** @deprecated 공용 mapJob 호환 — gujik 전용 이름 사용 권장 */
export const isRecruitListingPlaceholderImage = isGujikListingPlaceholderImage;

export function resolveGujikRegistrantListingImage(
  row: Record<string, unknown> | null | undefined,
): string {
  if (!row) return DEFAULT_JOB_IMAGE;
  const imgs =
    row.images && typeof row.images === 'object' && !Array.isArray(row.images)
      ? (row.images as Record<string, unknown>)
      : {};
  const firstArrayImage =
    Array.isArray(row.images) && row.images.length > 0
      ? String(row.images[0] ?? '').trim()
      : '';
  const firstPhoto =
    Array.isArray(row.photos) && row.photos.length > 0
      ? String(row.photos[0] ?? '').trim()
      : '';

  const corp = isGujikCorporateListingAuthor(row);
  const joinListingImage = String((row as Record<string, unknown>).listingImage || '').trim();
  const raw = corp
    ? pickStr(
        row.storeMainPhoto,
        row.sellerStorePhoto,
        row.storePhoto,
        imgs.storePhoto,
        imgs.store,
        imgs.storeMain,
        imgs.main,
        joinListingImage,
        row.image,
        firstArrayImage,
        firstPhoto,
      )
    : pickStr(
        row.idPhoto,
        imgs.profile,
        imgs.idPhoto,
        imgs.avatar,
        imgs.photo,
        joinListingImage,
        row.profilePhoto,
        row.profilePhotoUrl,
        row.profileImageUrl,
        row.authorImage,
        row.authorPhoto,
        row.registrantImage,
        row.registrantPhoto,
        row.memberImage,
        row.memberPhoto,
        row.userImage,
        row.userPhoto,
        row.avatar,
        row.image,
        firstArrayImage,
        firstPhoto,
      );
  const resolved = resolveBackendMediaUrl(raw);
  if (resolved) return resolved;
  const fallbackRaw = String(row.image || '').trim();
  const fallback =
    fallbackRaw && !isGujikListingPlaceholderImage(fallbackRaw)
      ? resolveBackendMediaUrl(fallbackRaw)
      : '';
  return fallback || DEFAULT_JOB_IMAGE;
}
