import React, { memo } from 'react';
import { Star } from 'lucide-react';
import { LISTING_CHIP_TEXT, LISTING_RATING_CHIP_ACTIVE } from '../../common/listingMetaChipUi';
import {
  formatJobListingRatingScore,
  parseJobListingRating,
} from '../../utils/listingAuthorDisplay';

function ratingToFivePointScore(raw: Record<string, unknown>): number {
  const parsed = parseJobListingRating(raw);
  if (parsed == null || !Number.isFinite(parsed)) return 0;
  return Math.min(5, Math.max(0, parsed));
}

function starClassForIndex(score: number, index: number): string {
  const pos = index + 1;
  if (score >= pos) return 'shrink-0 fill-amber-200 text-amber-200';
  if (score >= pos - 0.5) return 'shrink-0 fill-amber-200/50 text-amber-200/70';
  return 'shrink-0 fill-transparent text-amber-200/25';
}

/** 심부름 목록·상세 카드 — 등록자 평점(별 5 + 점수) */
const ErrandListingRatingChip = memo(function ErrandListingRatingChip({
  item,
  className = '',
}: {
  item: Record<string, unknown>;
  className?: string;
}) {
  const score = ratingToFivePointScore(item);
  const scoreText = formatJobListingRatingScore(item);

  return (
    <div
      className={`${LISTING_RATING_CHIP_ACTIVE} ${LISTING_CHIP_TEXT} w-full min-w-0 justify-center gap-1 px-1.5 py-1 text-[8px] ${className}`.trim()}
      aria-label={`평점 ${scoreText}점`}
    >
      <span className="inline-flex items-center gap-px" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} size={8} className={starClassForIndex(score, i)} strokeWidth={1.75} />
        ))}
      </span>
      <span className="tabular-nums font-black">{scoreText}</span>
    </div>
  );
});

export default ErrandListingRatingChip;
