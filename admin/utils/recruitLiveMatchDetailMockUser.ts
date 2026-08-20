/**
 * 실시간매칭 상세 — 등록자 회원가입 정보를 LiveMatchSignupMirrorColumn MockUser 로 변환.
 */
import type { MockUser } from '../components/admin/types';
import type { UserRegistrationData } from '../types';
import type { MemberDirectoryFromApi } from '../services/admin/memberSignupApi';
import { normalizeLiveMatchRating } from '../services/admin/liveMatchingRowMapping';

export function findMemberByLoginId(
  directory: MemberDirectoryFromApi | null,
  loginId: string,
): UserRegistrationData | null {
  const needle = String(loginId || '').trim().toLowerCase();
  if (!needle || !directory) return null;
  const all = [...directory.approved, ...directory.pending];
  return all.find((u) => String(u.id || '').trim().toLowerCase() === needle) ?? null;
}

export function memberRegistrationToMockUser(
  member: UserRegistrationData,
  opts: { rating?: number; row?: MockUser },
): MockUser {
  const isEmployer = member.role === 'Employer';
  const imgs = member.images || {};
  const listingImg = isEmployer ? imgs.storePhoto || imgs.businessReg : imgs.profile;
  const image = String(listingImg || opts.row?.image || '').trim();
  const rating =
    opts.rating != null
      ? normalizeLiveMatchRating(opts.rating)
      : normalizeLiveMatchRating(member.averageRating);

  return {
    ...member,
    status: String(member.status || 'Active'),
    category: member.jobCategory || opts.row?.category || '',
    loc: member.address || opts.row?.loc || '',
    image: image || opts.row?.image || '',
    rating,
    authorLoginId: member.id,
    id: member.id,
    role: member.role,
    date: member.date || '',
    color: member.color || (isEmployer ? 'purple' : 'blue'),
  };
}
