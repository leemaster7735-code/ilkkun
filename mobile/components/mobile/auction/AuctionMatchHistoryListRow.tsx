import React from 'react';
import { getItemId } from '../utils/itemHelpers';
import ProductAuctionCard from './ui/ProductAuctionCard';
import { resolveOriginListingForAuctionMatch } from '../../../services/auction/auctionMatchHelpers';

export type AuctionMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  onClick: () => void;
};

export default function AuctionMatchHistoryListRow({
  item,
  items,
  onClick,
}: AuctionMatchHistoryListRowProps) {
  const origin = resolveOriginListingForAuctionMatch(item, items);
  const display = origin ? { ...origin, ...item, isMatchHistory: true } : { ...item, isMatchHistory: true };
    return (
    <div
      key={String(getItemId(item))}
      data-auction-mh-scroll-id={String(getItemId(item))}
      className="mb-3 w-full min-w-0"
    >
      <ProductAuctionCard
        item={display}
        onClick={onClick}
        isMatchHistory
        className="cursor-pointer transition-all duration-300 active:scale-[0.99]"
      />
    </div>
  );
}
