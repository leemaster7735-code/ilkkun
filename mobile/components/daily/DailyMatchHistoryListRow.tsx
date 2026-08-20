/**
 * 구인매칭 탭 전용 MH 행 — RecruitMatchHistoryListRow 와 분리.
 */
import React from 'react';
import DailyMatchHistoryHandshakeCard from './ui/DailyMatchHistoryHandshakeCard';
import { getItemId } from '../mobile/utils/itemHelpers';
import {
  findOriginListing,
  resolveOriginListingForRecruit,
} from '../../services/daily/dailyMatchHelpers';
import {
  isDailyMatchTabHandshakeRow,
} from '../../services/daily/dailyMatchTabFilter';

export type DailyMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  userName?: string;
  authUserId?: string;
  onClick: () => void;
  onMatchExpire?: () => void;
};

export { isDailyMatchTabHandshakeRow as isGuinMatchHistoryHandshakeRow };
export { isDailyMatchTabHandshakeRow as isDailyMatchHistoryHandshakeRow };

export default function DailyMatchHistoryListRow({
  item,
  items,
  userName,
  authUserId,
  onClick,
  onMatchExpire,
}: DailyMatchHistoryListRowProps) {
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
      <DailyMatchHistoryHandshakeCard
        matchRow={item as Record<string, unknown>}
        originRow={originRow as Record<string, unknown> | null}
        viewer={{ userName, authUserId }}
        onClick={onClick}
        onMatchExpire={onMatchExpire}
      />
    </div>
  );
}
