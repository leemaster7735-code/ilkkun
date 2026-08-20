import React from 'react';
import { getItemId } from '../utils/itemHelpers';
import StoreListingCard from '../common/StoreListingCard';
import { enrichItemForStoreListingCard } from '../common/storePropertyListingDisplay';
import { resolveOriginListingForStoreTransferMatch } from '../../../services/storeTransfer/storeTransferMatchHelpers';
import {
  isStoreTransferFinalDoneStatus,
  isStoreTransferMhRowClickable,
  isStoreTransferOtherDoneStatus,
  STORE_TRANSFER_MH_STATUS,
} from '../../../services/storeTransfer/storeTransferMhStatus';

export type StoreMatchHistoryListRowProps = {
  item: Record<string, unknown>;
  items: ReadonlyArray<Record<string, unknown>>;
  onClick: () => void;
};

export default function StoreMatchHistoryListRow({
  item,
  items,
  onClick,
}: StoreMatchHistoryListRowProps) {
  const origin = resolveOriginListingForStoreTransferMatch(item, items);
  const merged = origin ? { ...origin, ...item, isMatchHistory: true } : { ...item, isMatchHistory: true };
  const display = enrichItemForStoreListingCard(merged);
  const status = String((item as { status?: string }).status || '').trim();
  const isMatching = status === '매칭중' || status === '일정협의중' || status === '확정대기';
  const isWaiting = status === '매칭확정';
  const isFinal = isStoreTransferFinalDoneStatus(status);
  const isOtherDone = isStoreTransferOtherDoneStatus(status);
  const isProgressDone = status === STORE_TRANSFER_MH_STATUS.PROGRESS_DONE;
  const clickable = isStoreTransferMhRowClickable(item);

  return (
    <button
      type="button"
      data-store-mh-scroll-id={String(getItemId(item))}
      onClick={() => {
        if (!clickable) return;
        onClick();
      }}
      disabled={!clickable}
      aria-disabled={!clickable}
      className={`relative w-full min-w-0 text-left [content-visibility:auto] [contain-intrinsic-size:auto_280px] ${
        clickable ? '' : 'cursor-not-allowed opacity-75'
      }`}
    >
      <StoreListingCard
        item={display}
        isMatching={isMatching}
        isWaiting={isWaiting || isProgressDone || isFinal}
        className={`transition-all duration-300 ${clickable ? 'cursor-pointer active:scale-[0.99]' : 'pointer-events-none'}`}
      />
      {isFinal || isOtherDone || isProgressDone ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span
            className={`rotate-[-18deg] rounded-lg border-2 px-4 py-2 text-[18px] font-black tracking-wider shadow-lg ${
              isFinal
                ? 'border-violet-300/90 bg-violet-600/85 text-white'
                : isOtherDone
                  ? 'border-slate-300/80 bg-slate-700/85 text-white/90'
                  : 'border-amber-300/90 bg-amber-600/85 text-white'
            }`}
          >
            {isFinal ? '최종완료' : isOtherDone ? '타완료' : '진행완료'}
          </span>
        </div>
      ) : null}
    </button>
  );
}
