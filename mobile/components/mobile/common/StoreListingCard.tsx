import React, { memo, useMemo } from 'react';
import { parseJobListingRating } from '../utils/listingAuthorDisplay';
import {
  buildStoreListingContractAmounts,
  resolveStorePropertyListingImage,
} from './storePropertyListingDisplay';
import StoreContractAmountPanel from './StoreContractAmountPanel';
import StoreListingCardHeader from './StoreListingCardHeader';
import StoreListingCardShell from './StoreListingCardShell';

export type StoreListingCardProps = {
  item: Record<string, unknown>;
  onClick?: () => void;
  className?: string;
  isMatching?: boolean;
  isWaiting?: boolean;
  /** 진행 중 매칭 1건 이상 — 목록 테두리 amber */
  highlightProgress?: boolean;
};

const StoreListingCard = memo(function StoreListingCard({
  item,
  onClick,
  className = '',
  isMatching = false,
  isWaiting = false,
  highlightProgress = false,
}: StoreListingCardProps) {
  const cardData = useMemo(() => {
    const imageUrl = resolveStorePropertyListingImage(item);
    const listingTitle = String(
      (item as any).storeListingTitle || (item as any).listingTitle || '',
    ).trim();
    const sellerName = String(
      (item as any).sellerDisplayName ||
        item.sellerStoreName ||
        item.storeName ||
        item.businessName ||
        item.name ||
        '',
    ).trim();
    const tradeReserved = !!item.tradeReserved;
    const isUrgent = !!(item as any).isUrgent;
    const status = String((item as any).status || '').trim();
    const fuelType = String((item as any).storeFuelType || (item as any).storeGasType || '').trim();
    const areaPyeong = (item as any).storeAreaPyeong;
    const contractType = String((item as any).storeContractType || '').trim();
    const contractAmounts =
      (item as any).contractAmounts || buildStoreListingContractAmounts(item);
    const addressShort = String((item as any).addressShort || '').trim();
    const memberNo = String((item as any).memberNoDisplay || '').trim();
    const memberNoKind = ((item as any).memberNoKind === 'personal' ? 'personal' : 'company') as
      | 'personal'
      | 'company';
    const receiptNo = String(
      (item as any).listingReceiptNoDisplay || (item as any).listingReceiptNo || '',
    ).trim();
    const rating = parseJobListingRating(item);

    return {
      imageUrl,
      listingTitle,
      sellerName,
      tradeReserved,
      isUrgent,
      status,
      fuelType,
      areaPyeong,
      contractType,
      contractAmounts,
      addressShort,
      memberNo,
      memberNoKind,
      receiptNo,
      rating,
    };
  }, [item]);

  const showUrgent = cardData.isUrgent || isMatching;
  const displayTitle = cardData.listingTitle || cardData.sellerName || '제목 없음';
  const showSellerLine = !!(cardData.listingTitle && cardData.sellerName);

  const statusBadges = (
    <>
      {cardData.tradeReserved ? (
        <span className="rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold text-amber-200">
          예약중
        </span>
      ) : null}
      {isMatching ? (
        <span className="shrink-0 rounded-full border border-amber-300/80 bg-amber-600/80 px-2 py-0.5 text-[9px] font-black">
          <span className="listing-status-text-matching">매칭중</span>
        </span>
      ) : cardData.status === '대기중' ? (
        <span className="shrink-0 rounded-full border border-cyan-400/80 bg-cyan-950/70 px-2 py-0.5 text-[9px] font-black">
          <span className="listing-status-text-waiting">대기중</span>
        </span>
      ) : !showUrgent && !isWaiting && cardData.status ? (
        <span className="shrink-0 rounded-full border border-white/20 bg-slate-500/20 px-2 py-0.5 text-[9px] font-extrabold text-white/80">
          {cardData.status}
        </span>
      ) : null}
    </>
  );

  return (
    <StoreListingCardShell
      className={className}
      onClick={onClick}
      highlightProgress={highlightProgress || isMatching}
    >
      <StoreListingCardHeader
        imageUrl={cardData.imageUrl}
        displayTitle={displayTitle}
        sellerName={cardData.sellerName}
        showSellerLine={showSellerLine}
        memberNo={cardData.memberNo}
        memberNoKind={cardData.memberNoKind}
        receiptNo={cardData.receiptNo}
        rating={cardData.rating}
        fuelType={cardData.fuelType}
        areaPyeong={cardData.areaPyeong}
        contractType={cardData.contractType}
        addressShort={cardData.addressShort}
        showUrgent={showUrgent}
        statusBadges={statusBadges}
        size="card"
      />

      <StoreContractAmountPanel
        amounts={cardData.contractAmounts}
        className="mt-3 w-full min-w-0 max-w-full"
      />
    </StoreListingCardShell>
  );
});

export default StoreListingCard;
