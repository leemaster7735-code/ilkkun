/**
 * 구인매칭 탭 전용 MH 행 — RecruitMatchHistoryListRow 와 분리.
 */
import React from 'react';
import GujikMatchHistoryHandshakeCard from './ui/GujikMatchHistoryHandshakeCard';
import { getItemId } from '../mobile/utils/itemHelpers';
import {
  findOriginListing,
  resolveOriginListingForRecruit,
} from '../../services/gujik/gujikMatchHelpers';
import {
  isGujikMatchTabHandshakeRow,
} from '../../services/gujik/gujikMatchTabFilter';

export type GujikMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  userName?: string;
  authUserId?: string;
  onClick: () => void;
  onMatchExpire?: () => void;
};

export { isGujikMatchTabHandshakeRow as isGuinMatchHistoryHandshakeRow };
export { isGujikMatchTabHandshakeRow as isGujikMatchHistoryHandshakeRow };

export default function GujikMatchHistoryListRow({
  item,
  items,
  userName,
  authUserId,
  onClick,
  onMatchExpire,
}: GujikMatchHistoryListRowProps) {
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
      <GujikMatchHistoryHandshakeCard
        matchRow={item as Record<string, unknown>}
        originRow={originRow as Record<string, unknown> | null}
        viewer={{ userName, authUserId }}
        onClick={onClick}
        onMatchExpire={onMatchExpire}
      />
    </div>
  );
}
