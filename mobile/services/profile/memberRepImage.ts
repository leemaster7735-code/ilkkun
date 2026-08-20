import { UserRole } from '../../types';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { loadMemberProfile, readCurrentLoginId } from './memberProfileStore';

function normalizeLoginIdForLookup(loginId: string): string {
  return String(loginId || '').trim().toLowerCase();
}

/** auth.user.id · localStorage 현재 로그인 id 순으로 프로필 조회용 id */
export function resolveEffectiveLoginId(preferred?: string | null): string {
  const candidates: string[] = [];
  const push = (v: string) => {
    const s = String(v || '').trim();
    if (!s) return;
    if (!candidates.includes(s)) candidates.push(s);
    const lower = normalizeLoginIdForLookup(s);
    if (lower && !candidates.includes(lower)) candidates.push(lower);
  };
  push(String(preferred || ''));
  push(readCurrentLoginId());
  for (const id of candidates) {
    if (loadMemberProfile(id)) return id;
  }
  return candidates[0] || '';
}

/** 기업=매장사진, 개인=증명사진 — 구인·채팅·다중채팅상담 공통 */
export function resolveMemberRepImageRaw(
  loginId: string,
  role?: UserRole | null,
): string {
  const effectiveId = resolveEffectiveLoginId(loginId);
  if (!effectiveId) return '';
  const prof = loadMemberProfile(effectiveId);
  if (!prof) return '';
  const imgs = prof.images && typeof prof.images === 'object' ? prof.images : {};
  const legacyImage = String(
    (prof as { image?: string; profileImage?: string }).image ||
      (prof as { profileImage?: string }).profileImage ||
      '',
  ).trim();
  const isEmployer =
    role === UserRole.EMPLOYER ||
    String(prof.role || '').toUpperCase() === UserRole.EMPLOYER ||
    String(prof.role || '').includes('기업');
  const raw = isEmployer
    ? String(imgs.storePhoto || legacyImage || '').trim()
    : String(imgs.profile || legacyImage || '').trim();
  return raw;
}

export function resolveMemberRepImageUrl(
  loginId: string,
  role?: UserRole | null,
): string {
  const raw = resolveMemberRepImageRaw(loginId, role);
  return resolveBackendMediaUrl(raw) || raw;
}
