import type { UserRegistrationData } from '../../../types';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';

/** 매칭 스냅샷만 있을 때 신청자(상대) 패널용 최소 회원 미리보기 객체 */
export function buildApplicantPreviewUser(listing: RealEstateAdminListing): UserRegistrationData | null {
  const p = listing.posting;
  const name = (p.matchCounterpartName ?? '').trim();
  const addr = (p.matchCounterpartAddress ?? '').trim();
  if (!name && !addr) return null;
  return {
    id: `match-applicant:${listing.id}`,
    name: name || '—',
    phone: '—',
    role: 'Worker',
    address: addr || '—',
    date: listing.registeredAt,
    status: 'Active',
    color: 'blue',
    introduction: p.isMatching
      ? '모바일 공고에서 매칭된 부동산·거래 신청(상대) 정보입니다. 상세 프로필은 매칭 완료 후 앱에서 확인할 수 있습니다.'
      : '신청자 연락처 등은 매칭 진행 후 앱·채팅에서 확인할 수 있습니다.',
  };
}

export function hasApplicantSnapshot(listing: RealEstateAdminListing): boolean {
  return buildApplicantPreviewUser(listing) !== null;
}
