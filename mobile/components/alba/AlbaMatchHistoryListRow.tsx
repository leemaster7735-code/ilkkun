/**
 * 구인매칭 탭 전용 MH 행 — RecruitMatchHistoryListRow 와 분리.
 */
import React from 'react';
import AlbaMatchHistoryHandshakeCard from './ui/AlbaMatchHistoryHandshakeCard';
import { getItemId } from '../mobile/utils/itemHelpers';
import {
  findOriginListing,
  resolveOriginListingForRecruit,
} from '../../services/alba/albaMatchHelpers';
import {
  isAlbaMatchTabHandshakeRow,
} from '../../services/alba/albaMatchTabFilter';

export type AlbaMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  userName?: string;
  authUserId?: string;
  onClick: () => void;
  onMatchExpire?: () => void;
};

export { isAlbaMatchTabHandshakeRow as isGuinMatchHistoryHandshakeRow };
export { isAlbaMatchTabHandshakeRow as isAlbaMatchHistoryHandshakeRow };

export default function AlbaMatchHistoryListRow({
  item,
  items,
  userName,
  authUserId,
  onClick,
  onMatchExpire,
}: AlbaMatchHistoryListRowProps) {
  const originId = String((item as { matchOriginId?: string }).matchOriginId || '').trim();
  const originRow =
    (resolveOriginListingForRecruit(items, originId, item) ||
      findOriginListing(items as Array<Record<string, unknown>>, originId)) ??
    null;

  return (
    <div
      key={getItemId(item)}
      data-guin-mh-scroll-id={String(getItemId(item))}
      className="mb-3 w-full min-w-0"
    >
      <AlbaMatchHistoryHandshakeCard
        matchRow={item as Record<string, unknown>}
        originRow={originRow as Record<string, unknown> | null}
        viewer={{ userName, authUserId }}
        onClick={onClick}
        onMatchExpire={onMatchExpire}
      />
    </div>
  );
}
