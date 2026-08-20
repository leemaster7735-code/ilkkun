import React from 'react';
import { Zap } from 'lucide-react';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';
import { getListingStripFields, getRegistrantSummaryLine } from './realEstateListingSummary';
import { ADMIN_SQUARE_THUMB_BOX, ADMIN_SQUARE_THUMB_IMG } from '../utils/adminPhotoClasses';

export interface RealEstateListingSummaryStripProps {
  listing: RealEstateAdminListing;
  onOpen: () => void;
}

/**
 * PC 부동산등록정보 — 모바일에서 가져온 건을 한 줄(가로 풀사이즈)로 요약.
 * 클릭 시 상세 팝업으로 연결.
 */
const RealEstateListingSummaryStrip: React.FC<RealEstateListingSummaryStripProps> = ({ listing, onOpen }) => {
  const cover = listing.representativeImageUrl || listing.image;
  const urgent = listing.posting.isUrgent;
  const { fuelType, areaLabel, contractSummary } = getListingStripFields(listing);
  const registrantLine = getRegistrantSummaryLine(listing.registrant);

  const cell =
    'flex min-h-[4.5rem] min-w-0 flex-1 flex-col justify-center border-white/[0.08] px-2 py-2 sm:px-3 md:min-h-[5rem]';
  const label = 'mb-0.5 text-[9px] font-bold uppercase tracking-wider text-white/40 sm:text-[10px]';
  const value = 'text-[11px] font-semibold leading-snug text-white/90 sm:text-xs md:text-sm';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full max-w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/55 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition hover:border-amber-500/40 hover:bg-slate-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 md:flex-row md:items-stretch"
    >
      {/* 부동산·점포임대 동일: 정사각 프레임 · 비율 유지(왜곡 없음) */}
      <div
        className={`${ADMIN_SQUARE_THUMB_BOX} border border-white/10 transition duration-300 group-hover:border-amber-500/35`}
      >
        <img
          src={cover}
          alt=""
          className={`${ADMIN_SQUARE_THUMB_IMG} transition duration-300 group-hover:opacity-95`}
          loading="lazy"
        />
        <span className="absolute left-2 top-2 rounded-md border border-amber-500/50 bg-black/70 px-2 py-0.5 text-[10px] font-bold text-amber-100 backdrop-blur-sm">
          {listing.kind}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col divide-y divide-white/[0.08] border-white/[0.08] md:flex-row md:divide-x md:divide-y-0">
        <div className={`${cell} md:max-w-[min(100%,20rem)] md:flex-[1.15]`}>
          <p className={label}>등록자 정보</p>
          <p className={`${value} line-clamp-3`} title={registrantLine}>
            {registrantLine}
          </p>
        </div>
        <div className={cell}>
          <p className={label}>연료 · 유형</p>
          <p className={`${value} line-clamp-2`} title={fuelType}>
            {fuelType}
          </p>
        </div>
        <div className={cell}>
          <p className={label}>면적</p>
          <p className={`${value} line-clamp-2`} title={areaLabel}>
            {areaLabel}
          </p>
        </div>
        <div className={`${cell} md:flex-[1.1]`}>
          <p className={label}>계약 조건</p>
          <p className={`${value} line-clamp-3`} title={contractSummary}>
            {contractSummary}
          </p>
        </div>
        <div className={`${cell} md:max-w-[min(100%,14rem)]`}>
          <p className={label}>금액</p>
          <p className={`${value} font-bold text-amber-100/95`}>{listing.amountSummary}</p>
        </div>
        <div className={`${cell} flex !min-h-[3.5rem] max-w-full shrink-0 items-center justify-center md:!min-h-0 md:w-[5.5rem] md:flex-none md:flex-col md:px-2`}>
          <p className={`${label} mb-1 hidden md:block`}>긴급</p>
          {urgent ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-orange-400/45 bg-orange-500/15 px-2.5 py-1.5 text-[11px] font-black text-orange-100">
              <Zap size={14} className="shrink-0" aria-hidden />
              긴급
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-white/35">일반</span>
          )}
        </div>
      </div>
    </button>
  );
};

export default RealEstateListingSummaryStrip;
