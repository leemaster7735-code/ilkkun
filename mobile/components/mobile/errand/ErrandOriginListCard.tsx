import React, { memo, useCallback } from 'react';
import { isErrandMatchHistoryRow } from '@ilkkun/errand-rules';
import { mergeErrandOriginIntoMatchRow } from '../../../services/errand/errandListingDisplay';
import { resolveErrandOriginInProgressMatchCount } from '../../../services/errand/errandListLiveMerge';
import { resolveErrandCardClick } from './useErrandCardClick';
import { getItemId } from '../utils/itemHelpers';
import ErrandListingCard from './ui/ErrandListingCard';
import { computeErrandRowModel } from './errandRowModel';
import type { ErrandDispatchListView } from '../../../services/errand/errandDispatchUi';

export type ErrandOriginListCardProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  title: string;
  userName: string;
  authUserId?: string;
  memberNo?: string;
  superAdmin?: boolean;
  getErrandDispatchViewForListing?: (id: string) => ErrandDispatchListView | null;
  onOpenMatching: (job: Record<string, unknown>, entrySource: 'list' | null) => void;
  onEditItem: (item: Record<string, unknown>) => void;
  onOpenCompletedDetail: (item: Record<string, unknown>) => void;
};

const ErrandOriginListCard = memo(function ErrandOriginListCard({
  item,
  items,
  title,
  userName,
  authUserId,
  memberNo,
  superAdmin = false,
  getErrandDispatchViewForListing,
  onOpenMatching,
  onEditItem,
  onOpenCompletedDetail,
}: ErrandOriginListCardProps) {
  const { errandDispatchView, errandListingFrozen, isErrandListingOrigin } = computeErrandRowModel(item, {
    isErrandMode: true,
    isMatchCompleteMode: false,
    isMatching: false,
    userName,
    auth: { user: { id: authUserId } },
    items: items as any[],
    getErrandDispatchViewForListing,
    mergeErrandOriginIntoMatchRow,
    isErrandMatchHistoryRow,
  });

  const handleClick = useCallback(() => {
    const action = resolveErrandCardClick(item, {
      title,
      userName,
      authUserId,
      memberNo,
      superAdmin,
      isErrandCompletedPage: false,
      items,
    });
    switch (action.type) {
      case 'openMatching':
        onOpenMatching(action.job, action.entrySource);
        break;
      case 'editItem':
        onEditItem(action.item);
        break;
      case 'openErrandCompletedDetail':
        onOpenCompletedDetail(action.item);
        break;
      default:
        break;
    }
  }, [
    item,
    title,
    userName,
    authUserId,
    memberNo,
    superAdmin,
    items,
    onOpenMatching,
    onEditItem,
    onOpenCompletedDetail,
  ]);

  const inProgressMatchCount =
    isErrandListingOrigin && !errandListingFrozen
      ? resolveErrandOriginInProgressMatchCount(item, items)
      : undefined;

  return (
    <button
      type="button"
      onClick={handleClick}
      className="w-full text-left transition-transform active:scale-[0.99]"
    >
      <ErrandListingCard
        item={item}
        dispatchStatus={errandDispatchView?.dispatchStatus}
        inProgressMatchCount={inProgressMatchCount}
      />
    </button>
  );
});

export default ErrandOriginListCard;

export function errandOriginListCardKey(item: Record<string, unknown>): string {
  return String(getItemId(item) || (item as { name?: string }).name || 'errand');
}
