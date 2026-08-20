import React from 'react';
import type { DailyPostingRow } from '../../services/daily/dailyTypes';
import {
  recruitDailyCardDisplayState,
  type RecruitActiveMhCountIndex,
} from '../../services/daily/dailyMatchHelpers';
import DailyLiveListingCardVisual from './ui/DailyLiveListingCardVisual';
import { DAILY_LIST_PAGE_ACCENT } from './dailyPageAccent';

export type DailyListingCardProps = {
  item: DailyPostingRow;
  userName: string;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onOpenReviews?: (name: string) => void;
  onClick: () => void;
};

const DailyListingCard: React.FC<DailyListingCardProps> = ({
  item,
  userName,
  listingPool,
  mhCountIndex,
  onOpenReviews,
  onClick,
}) => {
  const cardState = recruitDailyCardDisplayState(
    item as Record<string, unknown>,
    listingPool,
    mhCountIndex,
  );
  const isMatching = cardState.isMatching;
  const isWaiting = String((item as any).status || '').trim() === '대기중' && !isMatching;

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-full min-w-0 text-left [content-visibility:auto] [contain-intrinsic-size:auto_250px]"
    >
      <DailyLiveListingCardVisual
        item={item as Record<string, unknown>}
        pageTitle="일당"
        userName={userName}
        onOpenReviews={onOpenReviews}
        listPageAccent={DAILY_LIST_PAGE_ACCENT}
        includeExpandedBottom
        listingPool={listingPool}
        mhCountIndex={mhCountIndex}
        onClick={onClick}
        isMatching={isMatching}
        isWaiting={isWaiting}
      />
    </button>
  );
};

export default DailyListingCard;
