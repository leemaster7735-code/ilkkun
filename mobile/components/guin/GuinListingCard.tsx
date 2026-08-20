import React from 'react';
import type { GuinPostingRow } from '../../services/guin/guinTypes';
import { recruitGuinCardDisplayState } from '../../services/guin/guinListCardState';
import { GUIN_STATUS } from '../../services/guin/guinUiCanonical';
import type { RecruitActiveMhCountIndex } from '../../services/guin/guinMhRows';
import GuinLiveListingCardVisual from './ui/GuinLiveListingCardVisual';
import { GUIN_LIST_PAGE_ACCENT } from './guinPageAccent';

export type GuinListingCardProps = {
  item: GuinPostingRow;
  userName: string;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  mhPoolLoaded?: boolean;
  onOpenReviews?: (name: string) => void;
  onClick: () => void;
};

const GuinListingCard: React.FC<GuinListingCardProps> = ({
  item,
  userName,
  listingPool,
  mhCountIndex,
  mhPoolLoaded,
  onOpenReviews,
  onClick,
}) => {
  const guinCard = recruitGuinCardDisplayState(
    item as Record<string, unknown>,
    listingPool,
    mhCountIndex,
    mhPoolLoaded ? { mhPoolLoaded: true } : undefined,
  );
  const isMatching = guinCard.isMatching;
  const isGuinIdle =
    !isMatching &&
    guinCard.status === GUIN_STATUS.ORIGIN_GUIN_IDLE;

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-full min-w-0 text-left [content-visibility:auto] [contain-intrinsic-size:auto_250px]"
    >
      <GuinLiveListingCardVisual
        item={item as Record<string, unknown>}
        pageTitle="구인"
        userName={userName}
        onOpenReviews={onOpenReviews}
        listPageAccent={GUIN_LIST_PAGE_ACCENT}
        includeExpandedBottom
        listingPool={listingPool}
        mhCountIndex={mhCountIndex}
        mhPoolLoaded={mhPoolLoaded}
        onClick={onClick}
        isMatching={isMatching}
        isWaiting={isGuinIdle}
      />
    </button>
  );
};

export default GuinListingCard;
