import React from 'react';
import { Star } from 'lucide-react';
import { LISTING_RATING_CHIP_ACTIVE, LISTING_CHIP_TEXT } from '../../mobile/common/listingMetaChipUi';

/** 5점 만점 → 별 5개 (0.5 단위 반별) */
export function ratingToFivePointScore(score: number | null | undefined): number {
  if (score == null || !Number.isFinite(Number(score))) return 0;
  return Math.min(5, Math.max(0, Number(score)));
}

/** @deprecated 10점 스케일 호환 — 5점 입력 기준으로 변환 */
export function filledStarCountFromRating10(score: number | null | undefined): number {
  const s = ratingToFivePointScore(score);
  return Math.min(5, Math.max(0, Math.round(s)));
}

function starClassForIndex(score: number, index: number, isLight: boolean): string {
  const pos = index + 1;
  if (score >= pos) {
    return isLight ? 'shrink-0 fill-amber-400 text-amber-400' : 'shrink-0 fill-amber-200 text-amber-200';
  }
  if (score >= pos - 0.5) {
    return isLight
      ? 'shrink-0 fill-amber-400/45 text-amber-400/70'
      : 'shrink-0 fill-amber-200/50 text-amber-200/70';
  }
  return isLight ? 'shrink-0 fill-transparent text-white/30' : 'shrink-0 fill-transparent text-amber-200/25';
}

export type RecruitListingRatingStarsProps = {
  rating: number | null | undefined;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
  /** 일당·아르바이트 기업회원 밝은 카드 */
  tone?: 'default' | 'employerLight';
};

const RecruitListingRatingStars: React.FC<RecruitListingRatingStarsProps> = ({
  rating,
  onClick,
  className = '',
  tone = 'default',
}) => {
  const score = ratingToFivePointScore(rating);
  const scoreText = score.toFixed(1);
  const isLight = tone === 'employerLight';

  const inner = (
    <>
      <span className="inline-flex items-center gap-px" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} size={9} className={starClassForIndex(score, i, isLight)} strokeWidth={1.75} />
        ))}
      </span>
      <span className={`tabular-nums font-bold ${isLight ? 'text-amber-300' : ''}`}>{scoreText}</span>
    </>
  );

  const shell = isLight
    ? `ilk-rating-chip ilk-rating-chip-light inline-flex min-h-[1.625rem] w-full items-center justify-center gap-1 rounded-lg border-2 border-amber-500 bg-stone-900 px-1.5 py-1 text-[10px] font-bold leading-tight text-white shadow-[0_2px_8px_rgba(15,23,42,0.18)] ${className}`
    : `ilk-rating-chip ${LISTING_RATING_CHIP_ACTIVE} ${LISTING_CHIP_TEXT} ${className}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={shell} title="평점·후기 보기">
        {inner}
      </button>
    );
  }

  return <span className={shell}>{inner}</span>;
};

export default React.memo(RecruitListingRatingStars);
