import React, { memo, useMemo } from 'react';
import { resolveBackendMediaUrl } from '../../../../services/api/mediaUrl';
import {
  formatAuctionPriceDisplay,
  formatAuctionProductKind,
  formatAuctionMemberNoDisplay,
  getAuctionListingReceiptNo,
  getAuctionSellerDisplayName,
  getProductSalePriceDigits,
} from '../../../../utils/closureAuctionPage';
import { parseJobListingRating } from '../../utils/listingAuthorDisplay';
import { shortenPropertyAddress } from '../../common/storePropertyListingDisplay';
import { listingMetaGroupShell } from '../../common/listingMetaChipUi';
import StoreListingCardShell from '../../common/StoreListingCardShell';
import StoreListingCardHeader from '../../common/StoreListingCardHeader';
import StoreContractAmountPanel from '../../common/StoreContractAmountPanel';

export type LegacyProductAuctionListingCardProps = {
  item: Record<string, unknown>;
  className?: string;
  /** 진행 중 구매신청 1건 이상 — 목록 테두리 amber */
  highlightProgress?: boolean;
};

const LegacyProductAuctionListingCard = memo(function LegacyProductAuctionListingCard({
  item,
  className = '',
  highlightProgress = false,
}: LegacyProductAuctionListingCardProps) {
  const cardData = useMemo(() => {
    const rawImage = String(item.image || item.storeMainPhoto || '').trim();
    const imageUrl = rawImage ? resolveBackendMediaUrl(rawImage) || rawImage : '';
    const productName = String(item.productName || item.name || '').trim() || '상품';
    const sellerName = getAuctionSellerDisplayName(item);
    const productKind = formatAuctionProductKind(item.auctionProductKind);
    const priceDigits = getProductSalePriceDigits(item);
    const addressShort = shortenPropertyAddress(item.address) || '';
    const memberNo = formatAuctionMemberNoDisplay(item.sellerMemberNo ?? item.memberNo);
    const receiptNo = getAuctionListingReceiptNo(item);
    const rating = parseJobListingRating(item);
    const tradeReserved = !!item.tradeReserved;
    return {
      imageUrl,
      productName,
      sellerName,
      productKind,
      priceDigits,
      addressShort,
      memberNo,
      receiptNo,
      rating,
      tradeReserved,
    };
  }, [item]);

  const priceDisplay = formatAuctionPriceDisplay(cardData.priceDigits);
  const showSellerLine = !!(cardData.productName && cardData.sellerName && cardData.sellerName !== '-');

  const statusBadges = cardData.tradeReserved ? (
    <span className="rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold text-amber-200">
      예약중
    </span>
  ) : null;

  const productMetaStrip = (
    <div className={`${listingMetaGroupShell} mt-2 w-full min-w-0 max-w-full`}>
      <div className="flex w-full min-w-0 max-w-full items-stretch gap-1">
        <div className="min-w-0 flex-1 basis-0 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-1 text-center">
          <p className="text-[8px] font-bold text-white/45 mb-0.5 text-center">상품유형</p>
          <p className="text-[10px] font-bold text-cyan-300 truncate leading-snug text-center">
            {cardData.productKind}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <StoreListingCardShell className={className} highlightProgress={highlightProgress}>
      <StoreListingCardHeader
        imageUrl={cardData.imageUrl}
        displayTitle={cardData.productName}
        sellerName={cardData.sellerName}
        showSellerLine={showSellerLine}
        memberNo={cardData.memberNo}
        memberNoKind="company"
        receiptNo={cardData.receiptNo}
        rating={cardData.rating}
        fuelType=""
        areaPyeong={null}
        contractType=""
        addressShort={cardData.addressShort || undefined}
        statusBadges={statusBadges}
        imageAlt={cardData.productName}
        metaStrip={productMetaStrip}
      />

      <StoreContractAmountPanel
        amounts={[
          {
            label: '판매가격',
            value: priceDisplay === '-' ? '-' : `${priceDisplay}원`,
          },
        ]}
        className="mt-3 w-full min-w-0 max-w-full"
      />
    </StoreListingCardShell>
  );
});

export default LegacyProductAuctionListingCard;
