import React from 'react';
import type { GujikPostingRow } from '../../services/gujik/gujikTypes';
import {
  recruitGujikCardDisplayState,
  type RecruitActiveMhCountIndex,
} from '../../services/gujik/gujikMatchHelpers';
import GujikLiveListingCardVisual from './ui/GujikLiveListingCardVisual';
import { GUJIK_LIST_PAGE_ACCENT } from './gujikPageAccent';
import { SEEKER_STATUS } from '../../services/gujik/gujikUiCanonical';

export type GujikListingCardProps = {
  item: GujikPostingRow;
  userName: string;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onOpenReviews?: (name: string) => void;
  onClick: () => void;
};

const GujikListingCard: React.FC<GujikListingCardProps> = ({
  item,
  userName,
  listingPool,
  mhCountIndex,
  onOpenReviews,
  onClick,
}) => {
  const cardState = recruitGujikCardDisplayState(
    item as Record<string, unknown>,
    listingPool,
    mhCountIndex,
  );
  const isMatching = cardState.isMatching;
  const isSeekerIdle =
    !isMatching &&
    (cardState.status === SEEKER_STATUS.ORIGIN_SEEKER_IDLE ||
      cardState.status === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      cardState.status === '구인중' ||
      cardState.status === '대기중');

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-full min-w-0 text-left [content-visibility:auto] [contain-intrinsic-size:auto_250px]"
    >
      <GujikLiveListingCardVisual
        item={item as Record<string, unknown>}
        pageTitle="구직"
        userName={userName}
        onOpenReviews={onOpenReviews}
        listPageAccent={GUJIK_LIST_PAGE_ACCENT}
        includeExpandedBottom
        listingPool={listingPool}
        mhCountIndex={mhCountIndex}
        onClick={onClick}
        isMatching={isMatching}
        isWaiting={isSeekerIdle}
      />
    </button>
  );
};

export default GujikListingCard;
