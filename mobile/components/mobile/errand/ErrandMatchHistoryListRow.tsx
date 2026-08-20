/**
 * 심부름 매칭내역 행 — 구직매칭 Handshake 카드 레이아웃
 */
import React from 'react';
import { getItemId } from '../utils/itemHelpers';
import {
  findOriginListingForErrand,
  resolveOriginListingForErrand,
} from '../../../services/errand/errandMatchHelpers';
import ErrandMatchHistoryHandshakeCard from './ui/ErrandMatchHistoryHandshakeCard';

export type ErrandMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  userName?: string;
  authUserId?: string;
  onClick: () => void;
  onMatchExpire?: () => void;
};

export default function ErrandMatchHistoryListRow({
  item,
  items,
  userName,
  authUserId,
  onClick,
  onMatchExpire,
}: ErrandMatchHistoryListRowProps) {
  const originId = String((item as { matchOriginId?: string }).matchOriginId || '').trim();
  const originRow =
    resolveOriginListingForErrand(items, originId, item) ||
    findOriginListingForErrand(items, originId);

  return (
    <div
      key={String(getItemId(item))}
      data-errand-mh-scroll-id={String(getItemId(item))}
      className="mb-3 w-full min-w-0"
    >
      <ErrandMatchHistoryHandshakeCard
        matchRow={item}
        originRow={(originRow as Record<string, unknown> | null) ?? null}
        viewer={{ userName, authUserId }}
        onClick={onClick}
        onMatchExpire={onMatchExpire}
      />
    </div>
  );
}
