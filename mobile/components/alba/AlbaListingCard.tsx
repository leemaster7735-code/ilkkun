import React from 'react';
import type { AlbaPostingRow } from '../../services/alba/albaTypes';
import {
  recruitAlbaCardDisplayState,
  type RecruitActiveMhCountIndex,
} from '../../services/alba/albaMatchHelpers';
import AlbaLiveListingCardVisual from './ui/AlbaLiveListingCardVisual';
import { ALBA_LIST_PAGE_ACCENT } from './albaPageAccent';

export type AlbaListingCardProps = {
  item: AlbaPostingRow;
  userName: string;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onOpenReviews?: (name: string) => void;
  onClick: () => void;
};

const AlbaListingCard: React.FC<AlbaListingCardProps> = ({
  item,
  userName,
  listingPool,
  mhCountIndex,
  onOpenReviews,
  onClick,
}) => {
  const cardState = recruitAlbaCardDisplayState(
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
      <AlbaLiveListingCardVisual
        item={item as Record<string, unknown>}
        pageTitle="아르바이트"
        userName={userName}
        onOpenReviews={onOpenReviews}
        listPageAccent={ALBA_LIST_PAGE_ACCENT}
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

export default AlbaListingCard;
