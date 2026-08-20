import React, { useState } from 'react';
import '../../../styles/memberSignupPreview.css';
import { X, MapPin } from 'lucide-react';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';
import { SignupPreviewApprovalSection, SignupPreviewReadField } from '../member/signupPreviewUi';
import { getListingStripFields } from './realEstateListingSummary';

/** 모바일 등록 화면 대표 사진 — 부동산·점포임대 동일 크기(정사각형) */
export const REAL_ESTATE_REGISTER_PHOTO_CLASS =
  'group relative aspect-square w-full max-w-[280px] overflow-hidden rounded-xl border border-white/10 bg-black/40 text-left transition hover:border-white/25';

function boolKo(v: boolean): string {
  return v ? '예' : '아니요';
}

function displayText(s: string | undefined): string {
  const t = (s ?? '').trim();
  return t || '—';
}

export interface RealEstateListingSignupPreviewBodyProps {
  listing: RealEstateAdminListing;
  compact?: boolean;
  /** modal: 모바일 부동산/점포임대 등록 화면과 동일 순서·UI | list: 반복 카드용 스킨만 */
  variant?: 'modal' | 'list';
}

/**
 * 모바일 부동산·점포임대 **등록** 페이지와 동일 카드·항목 순서(SignupPreview 컴포넌트 재사용).
 * PC 관리자 상세 오른쪽 패널은 variant="modal" 로만 출력합니다.
 */
const RealEstateListingSignupPreviewBody: React.FC<RealEstateListingSignupPreviewBodyProps> = ({
  listing,
  compact,
  variant = 'modal',
}) => {
  const p = listing.posting;
  const cover = listing.representativeImageUrl || listing.image;
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const flowLabel = '부동산 등록';
  const matchName = (p.matchCounterpartName ?? '').trim();
  const matchAddr = (p.matchCounterpartAddress ?? '').trim();
  const showMatch = p.isMatching && (matchName || matchAddr);
  const strip = getListingStripFields(listing);

  return (
    <>
      {zoomedImage ? (
        <div
          className="fixed inset-0 z-[10003] flex cursor-zoom-out items-center justify-center bg-black/95 p-8"
          onClick={() => setZoomedImage(null)}
        >
          <img
            src={zoomedImage}
            alt=""
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-[zoomIn_0.3s_ease-out]"
          />
          <button
            type="button"
            className="absolute right-8 top-8 text-white/50 hover:text-white"
            aria-label="닫기"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedImage(null);
            }}
          >
            <X size={32} />
          </button>
        </div>
      ) : null}

      <div
        id={variant === 'list' ? undefined : 'store-transfer-signup-preview'}
        className={`rounded-2xl p-3 sm:p-4 ${variant === 'list' ? 're-store-listing-preview' : ''}`}
      >
        {variant === 'modal' ? (
          <p className="mb-5 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3 text-[11px] leading-relaxed text-white/55">
            모바일 앱 <span className="font-semibold text-violet-200/95">{flowLabel}</span> 화면과 동일한 순서·항목·카드
            톤입니다.
          </p>
        ) : null}

        <div className={`mx-auto space-y-5 ${compact ? 'max-w-full' : 'max-w-2xl'}`}>
          <SignupPreviewApprovalSection
            title="매장 사진"
            subtitle="모바일 등록 시 첨부한 대표 이미지입니다."
            accent="violet"
          >
            <button
              type="button"
              className={REAL_ESTATE_REGISTER_PHOTO_CLASS}
              onClick={() => setZoomedImage(cover)}
            >
              <img
                src={cover}
                alt=""
                className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100"
                loading="lazy"
              />
              <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-2 py-1.5 text-[10px] font-semibold text-white/85 backdrop-blur-sm">
                대표 사진
              </div>
            </button>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection
            title="공고 구분"
            subtitle="유형·업종·제목·상태·매칭·긴급 여부입니다."
            accent="violet"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="데이터 유형">{displayText(p.type)}</SignupPreviewReadField>
              <SignupPreviewReadField label="업종(카테고리)">{listing.kind}</SignupPreviewReadField>
              <SignupPreviewReadField label="상호 · 매장명">{displayText(listing.title)}</SignupPreviewReadField>
              <SignupPreviewReadField label="공고 상태">{displayText(p.status)}</SignupPreviewReadField>
              <SignupPreviewReadField label="매칭 진행 중">{boolKo(p.isMatching)}</SignupPreviewReadField>
              <SignupPreviewReadField label="긴급 공고">{boolKo(p.isUrgent)}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection
            title="시설 · 면적 · 계약"
            subtitle="모바일 등록 시 입력한 연료·유형, 전용면적, 계약 요약입니다."
            accent="violet"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="연료 · 유형">{strip.fuelType}</SignupPreviewReadField>
              <SignupPreviewReadField label="면적">{strip.areaLabel}</SignupPreviewReadField>
              <SignupPreviewReadField label="계약 조건">{strip.contractSummary}</SignupPreviewReadField>
              <SignupPreviewReadField label="금액 요약">{displayText(listing.amountSummary)}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection
            title="고용 · 근무 조건"
            subtitle="고용 형태·보험·퇴직금·기간·시간·휴무입니다."
            accent="violet"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="고용 형태">{displayText(p.employmentType)}</SignupPreviewReadField>
              <SignupPreviewReadField label="4대보험">{boolKo(p.insurance)}</SignupPreviewReadField>
              <SignupPreviewReadField label="퇴직금">{boolKo(p.severance)}</SignupPreviewReadField>
              <SignupPreviewReadField label="기간">{displayText(p.period)}</SignupPreviewReadField>
              <SignupPreviewReadField label="근무 시간">{displayText(p.workTime)}</SignupPreviewReadField>
              <SignupPreviewReadField label="휴무">{displayText(p.holiday)}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection title="근무지" subtitle="등록 시 입력한 주소입니다." accent="violet">
            <SignupPreviewReadField label="주소">
              <span className="inline-flex items-start gap-2 font-normal">
                <MapPin size={14} className="mt-0.5 shrink-0 text-white/35" />
                <span>{displayText(listing.address)}</span>
              </span>
            </SignupPreviewReadField>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection title="급여" subtitle="급여 유형 및 금액입니다." accent="violet">
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="급여 유형">{displayText(p.payType)}</SignupPreviewReadField>
              <SignupPreviewReadField label="급여">{displayText(p.payAmount)}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection title="모집" subtitle="모집 인원 및 국적 조건입니다." accent="violet">
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="모집 인원 (현재 / 전체)">
                {p.recruitCurrent} / {p.recruitTotal}
              </SignupPreviewReadField>
              <SignupPreviewReadField label="국적">{displayText(p.nationality)}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          {showMatch ? (
            <SignupPreviewApprovalSection
              title="매칭 상대"
              subtitle="매칭 진행 중일 때 입력·연결된 상대 정보입니다."
              accent="violet"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <SignupPreviewReadField label="상대 이름">{matchName || '—'}</SignupPreviewReadField>
                <SignupPreviewReadField label="상대 주소">{matchAddr || '—'}</SignupPreviewReadField>
              </div>
            </SignupPreviewApprovalSection>
          ) : null}

          <SignupPreviewApprovalSection title="상세 내용" subtitle="모바일 다줄 입력과 동일합니다." accent="violet">
            <SignupPreviewReadField label="상세 설명">
              <span className="whitespace-pre-wrap font-normal text-white/85">
                {(listing.storeDeliveryNote ?? listing.message ?? '').trim() || '등록된 내용이 없습니다.'}
              </span>
            </SignupPreviewReadField>
          </SignupPreviewApprovalSection>
        </div>
      </div>
    </>
  );
};

export default RealEstateListingSignupPreviewBody;
