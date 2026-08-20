import React, { useMemo } from 'react';
import { Building2, UserCircle2 } from 'lucide-react';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';
import MemberSignupPreviewBody from '../member/MemberSignupPreviewBody';
import RealEstateMobileStoreDetailBody from '../realEstate/RealEstateMobileStoreDetailBody';
import JobLocationMap from '../../common/map/JobLocationMap';
import { buildApplicantPreviewUser } from '../realEstate/realEstateApplicantUser';
import {
  LiveMatchDetailColumn,
  LiveMatchDetailIntro,
  LiveMatchDetailShell,
} from './liveMatchDetailShared';

export type RealEstateDetailContext = 'progress' | 'completed';

export interface RealEstateListingDetailModalProps {
  listing: RealEstateAdminListing;
  onClose: () => void;
  context?: RealEstateDetailContext;
}

const MAP_ROW_HEIGHT = '260px';

function modalTitle(context: RealEstateDetailContext): string {
  return context === 'completed' ? '부동산등록완료상세' : '부동산등록상세';
}

const RealEstateListingDetailModal: React.FC<RealEstateListingDetailModalProps> = ({
  listing,
  onClose,
  context = 'progress',
}) => {
  const applicantUser = useMemo(() => buildApplicantPreviewUser(listing), [listing]);
  const registrantLabel = `${listing.kind} 등록자`;
  const applicantLabel = `${listing.kind} 신청자`;
  const mapAddress = String(listing.address || '')
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();

  return (
    <LiveMatchDetailShell
      titleId="real-estate-listing-detail-title"
      title={modalTitle(context)}
      subtitle={[listing.kind, listing.title].filter(Boolean).join(' · ')}
      metaLine={listing.address ? `주소 ${listing.address}` : null}
      icon={Building2}
      iconClassName="border-violet-400/30 bg-violet-500/15 text-violet-100"
      onClose={onClose}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row lg:min-h-[280px] lg:max-h-[42vh]">
          <LiveMatchDetailColumn
            accentClass="text-cyan-200/90"
            gradientClass="bg-gradient-to-r from-cyan-900/40 to-transparent"
            label={registrantLabel}
            description="공고를 등록한 회원 · 가입 시 입력·첨부 내역"
            intro={
              <LiveMatchDetailIntro>
                부동산(점포임대) 등록 회원의 가입·첨부 정보를 매칭상세와 동일 레이아웃으로 표시합니다.
              </LiveMatchDetailIntro>
            }
          >
            <MemberSignupPreviewBody user={listing.registrant} compact realEstateRegistrant />
          </LiveMatchDetailColumn>

          <LiveMatchDetailColumn
            accentClass="text-amber-200/90"
            gradientClass="bg-gradient-to-r from-amber-900/40 to-transparent"
            label={applicantLabel}
            description="매칭·신청 스냅샷(이름·주소). 상세는 앱·채팅에서 확인"
            intro={
              <LiveMatchDetailIntro>
                모바일에서 매칭이 진행되면 상대 회원 정보가 여기 표시됩니다.
              </LiveMatchDetailIntro>
            }
          >
            {applicantUser ? (
              <MemberSignupPreviewBody user={applicantUser} compact />
            ) : (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-slate-900/40 px-6 py-10 text-center">
                <UserCircle2 size={40} className="text-white/20" />
                <p className="text-sm font-semibold text-white/55">신청·매칭 정보 없음</p>
                <p className="max-w-sm text-[11px] leading-relaxed text-white/35">
                  모바일에서 매칭이 진행되면 상대 이름·주소가 여기 표시됩니다.
                </p>
              </div>
            )}
          </LiveMatchDetailColumn>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-white/10 bg-slate-950/15">
          <div className="shrink-0 border-b border-white/10 bg-gradient-to-r from-violet-950/35 to-transparent px-4 py-2.5 sm:px-5">
            <p className="lmd-col-label font-bold uppercase tracking-wider text-violet-200/90">
              {listing.kind} 상세
            </p>
            <p className="lmd-col-desc font-medium text-white/80">모바일 목록 카드→상세와 동일 본문</p>
          </div>
          <RealEstateMobileStoreDetailBody listing={listing} showMap={false} />
        </div>

        <div className="shrink-0 border-t border-white/10 bg-slate-950/40 px-4 py-3 sm:px-5">
          <p className="lmd-col-label mb-2 font-bold uppercase tracking-wider text-emerald-200/90">위치 지도</p>
          <JobLocationMap address={mapAddress} height={MAP_ROW_HEIGHT} className="w-full min-w-0" />
        </div>
      </div>
    </LiveMatchDetailShell>
  );
};

export default RealEstateListingDetailModal;
