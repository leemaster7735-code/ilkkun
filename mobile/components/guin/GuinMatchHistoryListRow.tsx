/**
 * 구인매칭 탭 전용 MH 행 — RecruitMatchHistoryListRow 와 분리.
 */
import React from 'react';
import GuinMatchHistoryHandshakeCard from './ui/GuinMatchHistoryHandshakeCard';
import { getItemId } from '../mobile/utils/itemHelpers';
import {
  findOriginListing,
  resolveOriginListingForRecruit,
} from '../../services/guin/matchDetail/guinMatchTabFacade';
import {
  isGuinMatchTabHandshakeRow,
} from '../../services/guin/guinMatchTabFilter';

export type GuinMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  userName?: string;
  authUserId?: string;
  onClick: () => void;
  onMatchExpire?: (row: Record<string, unknown>) => void;
};

export { isGuinMatchTabHandshakeRow as isGuinMatchHistoryHandshakeRow };

export default function GuinMatchHistoryListRow({
  item,
  items,
  userName,
  authUserId,
  onClick,
  onMatchExpire,
}: GuinMatchHistoryListRowProps) {
  const originId = String((item as { matchOriginId?: string }).matchOriginId || '').trim();
  const originRow =
    (resolveOriginListingForRecruit(items, originId, item) ||
      findOriginListing(items as Array<Record<string, unknown>>, originId)) ??
    null;

  return (
    <div
      key={getItemId(item)}
      data-guin-mh-scroll-id={String(getItemId(item))}
      className="mb-3 w-full min-w-0 max-w-none"
    >
      <GuinMatchHistoryHandshakeCard
        matchRow={item as Record<string, unknown>}
        originRow={originRow as Record<string, unknown> | null}
        viewer={{ userName, authUserId }}
        hideMemberNumbers
        onClick={onClick}
        onMatchExpire={onMatchExpire}
      />
    </div>
  );
}
