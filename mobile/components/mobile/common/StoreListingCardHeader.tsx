import React, { useCallback } from 'react';
import { Store, Zap } from 'lucide-react';
import { appendListingCardImageParams } from '../../../services/api/mediaUrl';
import { RECRUIT_MEMBER_PHOTO_BOX } from '../constants/recruitMemberPhotoLayout';
import { STORE_LISTING_PHOTO_COL } from './storeListingSectionStyles';
import GuinListingRatingStars from '../../guin/ui/GuinListingRatingStars';
import StoreListingMetaStrip from './StoreListingMetaStrip';
import StoreListingAddressChip from './StoreListingAddressChip';
import { ListingMemberNoLines, ListingReceiptNoLines } from './listingReceiptNoDisplay';

export type StoreListingCardHeaderProps = {
  imageUrl: string;
  displayTitle: string;
  sellerName: string;
  showSellerLine: boolean;
  memberNo: string;
  memberNoKind: 'personal' | 'company';
  receiptNo: string;
  rating?: number;
  fuelType: string;
  areaPyeong: string | number | null | undefined;
  contractType: string;
  showUrgent?: boolean;
  addressShort?: string;
  statusBadges?: React.ReactNode;
  imageAlt?: string;
  rawImageUrl?: boolean;
  size?: 'card' | 'detail';
  className?: string;
  /** 기본 연료·면적·계약 스트립 대신 사용 (상품판매 등) */
  metaStrip?: React.ReactNode;
};

/** 부동산·점포임대 — 사진 상단↔제목 정렬, 메타 풀폭, 평점은 접수번호 아래 */
export function StoreListingCardHeader({
  imageUrl,
  displayTitle,
  sellerName,
  showSellerLine,
  memberNo,
  memberNoKind,
  receiptNo,
  rating,
  fuelType,
  areaPyeong,
  contractType,
  showUrgent = false,
  addressShort,
  statusBadges,
  imageAlt,
  rawImageUrl = false,
  size = 'card',
  className = '',
  metaStrip,
}: StoreListingCardHeaderProps) {
  const handleImageError = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    img.onerror = null;
    img.src =
      'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=560&auto=format&fit=crop&q=78';
  }, []);

  const src = rawImageUrl ? imageUrl : appendListingCardImageParams(imageUrl);

  return (
    <div className={`w-full min-w-0 max-w-full ${className}`.trim()}>
      <div className="flex items-start gap-3">
        <div className={`flex ${STORE_LISTING_PHOTO_COL} flex-col`}>
          <div
            className={`relative ${RECRUIT_MEMBER_PHOTO_BOX} overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]`}
          >
            {imageUrl ? (
              <>
                <img
                  src={src}
                  alt={imageAlt || displayTitle}
                  className="block h-full w-full min-h-0 min-w-0 select-none object-cover object-center ilk-sharp-media"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={handleImageError}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </>
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Store size={28} className="text-white/20" />
              </div>
            )}
            {showUrgent ? (
              <span className="absolute right-0 top-0 z-10 inline-flex items-center gap-0.5 rounded-bl-lg rounded-tr-xl border border-rose-400/60 border-t-0 border-r-0 bg-gradient-to-br from-rose-600/95 to-rose-950/95 px-1.5 py-[3px] text-[8px] font-black leading-none text-rose-50 shadow-[0_4px_12px_rgba(244,63,94,0.35)]">
                <Zap size={9} className="shrink-0 fill-rose-100 text-rose-100" aria-hidden />
                긴급
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
          <div className="flex items-start justify-between gap-2">
            <h3
              className={`min-w-0 flex-1 font-black leading-snug tracking-tight text-violet-200 break-words ${
                size === 'detail' ? 'text-[16px]' : 'text-[15px] line-clamp-2'
              }`}
            >
              {displayTitle}
            </h3>
            {statusBadges ? (
              <div className="flex shrink-0 flex-col items-end gap-1">{statusBadges}</div>
            ) : null}
          </div>

          {showSellerLine ? (
            <p className="text-[13px] font-bold leading-snug text-amber-100/95 break-words">
              {sellerName}
            </p>
          ) : null}

          <div className="space-y-0.5">
            <ListingMemberNoLines kind={memberNoKind} memberNo={memberNo} />
            <ListingReceiptNoLines receiptNo={receiptNo} />
          </div>

          <div className="mt-0.5 flex w-full min-w-0 flex-col gap-1.5">
            <GuinListingRatingStars rating={rating} className="w-full justify-center" />
            {addressShort ? (
              <StoreListingAddressChip address={addressShort} size={size} />
            ) : null}
          </div>
        </div>
      </div>

      {metaStrip !== undefined ? (
        metaStrip
      ) : (
        <StoreListingMetaStrip
          fuelType={fuelType}
          areaPyeong={areaPyeong}
          contractType={contractType}
          size={size}
          className="mt-2 w-full min-w-0 max-w-full"
        />
      )}
    </div>
  );
}

export default StoreListingCardHeader;
