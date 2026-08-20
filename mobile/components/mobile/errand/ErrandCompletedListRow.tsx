/**
 * 심부름매칭 탭 — 매칭완료 원글 카드 (구 매칭내역·심부름완료 페이지와 동일 ErrandListingCard).
 */
import React from 'react';
import { getItemId } from '../utils/itemHelpers';
import ErrandListingCard from './ui/ErrandListingCard';

export type ErrandCompletedListRowProps = {
  origin: Record<string, unknown>;
  onClick: () => void;
};

export default function ErrandCompletedListRow({
  origin,
  onClick,
}: ErrandCompletedListRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-3 w-full min-w-0 text-left"
      data-errand-completed-scroll-id={String(getItemId(origin))}
    >
      <ErrandListingCard item={origin} />
    </button>
  );
}
