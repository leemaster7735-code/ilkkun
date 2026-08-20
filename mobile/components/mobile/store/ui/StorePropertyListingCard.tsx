import React, { memo, useMemo } from 'react';
import { MapPin, Star } from 'lucide-react';
import GuinStyleListingCardShell from '../../common/GuinStyleListingCardShell';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../../common/listingReceiptNoDisplay';
import {
  buildStorePropertyListingMetaRows,
  resolvePropertyMemberNoDisplay,
  resolveStorePropertyListingImage,
  shortenPropertyAddress,
} from '../../common/storePropertyListingDisplay';
import { parseJobListingRating } from '../../utils/listingAuthorDisplay';

export type StorePropertyListingCardProps = {
  item: Record<string, unknown>;
  pageTitle: string;
  onClick?: () => void;
  className?: string;
};

function RatingRow({ item }: { item: Record<string, unknown> }) {
  const rating = parseJobListingRating(item);
  if (rating == null) return null;
  const filled = Math.min(5, Math.max(0, Math.round(rating)));
  return (
    <div className="flex w-full items-center justify-center gap-0.5 pt-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          size={11}
          className={
            i < filled ? 'shrink-0 fill-amber-200 text-amber-200' : 'shrink-0 fill-transparent text-amber-200/25'
          }
          aria-hidden
        />
      ))}
      <span className="ml-1 text-[9px] font-bold tabular-nums text-amber-200/90">{rating.toFixed(1)}</span>
    </div>
  );
}

const StorePropertyListingCard = memo(function StorePropertyListingCard({
  item,
  pageTitle,
  onClick,
  className = '',
}: StorePropertyListingCardProps) {
  const card = useMemo(() => {
    const title = String(item.name || item.title || item.storeName || '매장').trim();
    const imageUrl = resolveStorePropertyListingImage(item);
    const memberNo = resolvePropertyMemberNoDisplay(item);
    const receiptNo = String(item.listingReceiptNo || '').trim() || undefined;
    const address = shortenPropertyAddress(item.address);
    const metaRows = buildStorePropertyListingMetaRows(item);
    const status = String(item.status || '').trim();
    const isLease =
      pageTitle === '상점임대' ||
      pageTitle === '점포임대' ||
      pageTitle === '상가임대' ||
      String(item.category || '').includes('임대');
    return { title, imageUrl, memberNo, receiptNo, address, metaRows, status, isLease };
  }, [item, pageTitle]);

  const addressBadgeClass = card.isLease
    ? 'bg-slate-950 border border-cyan-400/90 text-white shadow-none'
    : 'bg-slate-950 border border-emerald-400/90 text-white shadow-none';

  return (
    <GuinStyleListingCardShell
      className={className}
      onClick={onClick}
      imageUrl={card.imageUrl}
      imageAlt={card.title}
      title={card.title}
      showUrgent={!!item.isUrgent}
      topRight={
        card.status ? (
          <span className="whitespace-nowrap rounded-full border border-white/20 bg-slate-800/80 px-2 py-0.5 text-[9px] font-bold text-white/85">
            {card.status === '매칭중' ? (
              <span className="listing-status-text-matching">{card.status}</span>
            ) : card.status === '대기중' ? (
              <span className="listing-status-text-waiting">{card.status}</span>
            ) : (
              card.status
            )}
          </span>
        ) : null
      }
      idBlock={
        <>
          <ListingMemberNoLines kind="company" memberNo={card.memberNo} />
          <ListingReceiptNoLines receiptNo={card.receiptNo} />
        </>
      }
      belowIdBlock={<RatingRow item={item} />}
      footer={
        <div className="space-y-2">
          {card.address ? (
            <div
              className={`inline-flex max-w-full items-start gap-1 rounded-lg px-2 py-1 text-[10px] font-medium leading-snug ${addressBadgeClass}`}
            >
              <MapPin size={11} className="mt-0.5 shrink-0 text-amber-300/90" aria-hidden />
              <span className="min-w-0 break-words">{card.address}</span>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
            {card.metaRows.map((row) => (
              <div key={row.label} className="flex items-start gap-1.5 text-[10px] leading-snug">
                <span className="w-[4.25rem] shrink-0 font-medium text-white/45">{row.label}</span>
                <span
                  className={`min-w-0 flex-1 break-words tabular-nums ${row.highlight ? 'font-black text-amber-200' : 'text-white/90'}`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      }
    />
  );
});

export default StorePropertyListingCard;
