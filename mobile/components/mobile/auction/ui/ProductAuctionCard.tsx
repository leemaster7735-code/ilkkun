import React, { memo, useMemo } from 'react';
import GuinStyleListingCardShell from '../../common/GuinStyleListingCardShell';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../../common/listingReceiptNoDisplay';
import { resolveBackendMediaUrl } from '../../../../services/api/mediaUrl';
import {
  formatAuctionListingDateLabel,
  formatAuctionMemberNoDisplay,
  formatAuctionPriceDisplay,
  formatAuctionProductKind,
  getAuctionListingEndIso,
  getAuctionListingReceiptNo,
  getAuctionListingStartIso,
  getAuctionSellerDisplayName,
  getProductSalePriceDigits,
} from '../../../../utils/closureAuctionPage';

export type ProductAuctionCardProps = {
  item: Record<string, unknown>;
  onClick?: () => void;
  className?: string;
  isMatchHistory?: boolean;
  isMatching?: boolean;
  isWaiting?: boolean;
};

function MetaRow({ label, value, valueClassName = '' }: { label: string; value: string; valueClassName?: string }) {
  return (
    <div className="flex items-start gap-1.5 text-[10px] leading-snug">
      <span className="w-[4.25rem] shrink-0 font-medium text-white/45">{label}</span>
      <span className={`min-w-0 flex-1 break-all tabular-nums ${valueClassName}`}>{value}</span>
    </div>
  );
}

const ProductAuctionCard = memo(function ProductAuctionCard({
  item,
  onClick,
  className = '',
  isMatchHistory = false,
}: ProductAuctionCardProps) {
  const cardData = useMemo(() => {
    const rawImage = String(item.image || item.storeMainPhoto || '').trim();
    const imageUrl = rawImage ? resolveBackendMediaUrl(rawImage) || rawImage : '';
    const productName = String(item.productName || item.name || '').trim() || '상품';
    const sellerName = getAuctionSellerDisplayName(item);
    const memberNo = formatAuctionMemberNoDisplay(item.sellerMemberNo ?? item.memberNo);
    const receiptNo = getAuctionListingReceiptNo(item);
    const productKind = formatAuctionProductKind(item.auctionProductKind);
    const startLabel = formatAuctionListingDateLabel(getAuctionListingStartIso(item));
    const endLabel = formatAuctionListingDateLabel(getAuctionListingEndIso(item));
    const purchasePrice = formatAuctionPriceDisplay(item.auctionInstantPrice);
    const salePrice = formatAuctionPriceDisplay(getProductSalePriceDigits(item));
    const status = String(item.status || '').trim();
    const tradeReserved = !!item.tradeReserved;
    const auctionOutcome = String(item.auctionOutcome || '').trim();
    const isSold = auctionOutcome === 'sold';
    const isUnsold = auctionOutcome === 'unsold';
    const sellerDelivered = Number(item.auctionSellerDeliveredAt || 0) > 0;
    const buyerReceived = String(item.auctionBuyerReceiptStatus || '') === 'received';
    const tradeCompleted = Number(item.auctionTradeCompletedAt || 0) > 0;

    return {
      imageUrl,
      productName,
      sellerName,
      memberNo,
      receiptNo,
      productKind,
      startLabel,
      endLabel,
      purchasePrice,
      salePrice,
      status,
      tradeReserved,
      isSold,
      isUnsold,
      sellerDelivered,
      buyerReceived,
      tradeCompleted,
    };
  }, [item]);

  const statusBadgeClass = useMemo(() => {
    if (isMatchHistory) {
      if (cardData.tradeCompleted) return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50';
      if (cardData.sellerDelivered && !cardData.buyerReceived) return 'bg-amber-500/20 text-amber-200 border-amber-400/50';
      if (cardData.isSold) return 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50';
      if (cardData.isUnsold) return 'bg-slate-500/20 text-slate-300 border-slate-400/50';
    }
    if (cardData.status === '판매중') return 'bg-rose-500/20 text-rose-200 border-rose-400/50';
    if (cardData.status === '판매완료') return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50';
    return 'bg-slate-500/20 text-white/80 border-white/20';
  }, [isMatchHistory, cardData]);

  const statusLabel = useMemo(() => {
    if (isMatchHistory) {
      if (cardData.tradeCompleted) return '거래완료';
      if (cardData.sellerDelivered && !cardData.buyerReceived) return '전달완료';
      if (cardData.isSold) return '구매확정';
      if (cardData.isUnsold) return '미판매';
    }
    return cardData.status || '판매중';
  }, [isMatchHistory, cardData]);

  return (
    <GuinStyleListingCardShell
      className={className}
      onClick={onClick}
      imageUrl={cardData.imageUrl}
      imageAlt={cardData.productName}
      title={cardData.productName}
      showUrgent={!!item.isUrgent}
      topRight={
        <>
          {cardData.tradeReserved ? (
            <span className="whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold text-amber-200">
              예약중
            </span>
          ) : null}
          <span
            className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass}`}
          >
            {statusLabel === '매칭중' ? (
              <span className="listing-status-text-matching">{statusLabel}</span>
            ) : statusLabel === '대기중' ? (
              <span className="listing-status-text-waiting">{statusLabel}</span>
            ) : (
              statusLabel
            )}
          </span>
        </>
      }
      idBlock={
        <>
          <p className="font-mono text-[10px] font-bold leading-snug text-cyan-300">
            <span className="block text-white/50">등록자</span>
            <span className="block break-words text-white/90">{cardData.sellerName}</span>
          </p>
          <ListingMemberNoLines kind="company" memberNo={cardData.memberNo} />
          <ListingReceiptNoLines receiptNo={cardData.receiptNo} />
        </>
      }
      footer={
        <div className="grid grid-cols-1 gap-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
          <MetaRow label="상품유형" value={cardData.productKind} valueClassName="font-semibold text-cyan-200/95" />
          <MetaRow
            label="접수·마감"
            value={`${cardData.startLabel} · ${cardData.endLabel}`}
            valueClassName="text-white/85 text-[9px]"
          />
          <MetaRow
            label="상품구입가"
            value={cardData.purchasePrice === '-' ? '-' : `${cardData.purchasePrice}원`}
            valueClassName="font-bold text-violet-200/95"
          />
          <MetaRow
            label="판매가격"
            value={cardData.salePrice === '-' ? '-' : `${cardData.salePrice}원`}
            valueClassName="font-black text-amber-300"
          />
        </div>
      }
    />
  );
});

export default memo(ProductAuctionCard);
