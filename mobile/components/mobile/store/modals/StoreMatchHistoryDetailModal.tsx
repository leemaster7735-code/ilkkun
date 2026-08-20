/**
 * 부동산 매칭내역 상세 — RecruitMatchHistoryDetailModal 미사용.
 */
import React from 'react';
import { MessageSquare, X } from 'lucide-react';
import { MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS, MOBILE_BOTTOM_ACTION_GRID, MOBILE_GLASS_BTN, MOBILE_GLASS_BTN_VIOLET } from '../../constants/mobileContentLayout';
import { MobileListingDetailFooterDock } from '../../common/MobileListingDetailFooterDock';
import StoreListingCard from '../../common/StoreListingCard';
import { enrichItemForStoreListingCard } from '../../common/storePropertyListingDisplay';
import { resolveOriginListingForStoreTransferMatch } from '../../../../services/storeTransfer/storeTransferMatchHelpers';
import {
  isStoreTransferFinalDoneStatus,
  isStoreTransferOtherDoneStatus,
  STORE_TRANSFER_MH_STATUS,
} from '../../../../services/storeTransfer/storeTransferMhStatus';

export type StoreMatchHistoryDetailModalProps = {
  isOpen: boolean;
  matchRow: Record<string, unknown> | null;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  onClose: () => void;
  onOpenMatchChat?: () => void;
};

const StoreMatchHistoryDetailModal: React.FC<StoreMatchHistoryDetailModalProps> = ({
  isOpen,
  matchRow,
  allItems = [],
  onClose,
  onOpenMatchChat,
}) => {
  if (!isOpen || !matchRow) return null;
  const status = String((matchRow as { status?: string }).status || '').trim();
  if (isStoreTransferOtherDoneStatus(status)) {
    return (
      <div className="fixed inset-0 z-[240] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
        <div className={MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS}>
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h2 className="text-sm font-bold text-white">부동산 진행 상세</h2>
            <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
              <X size={18} />
            </button>
          </div>
          <div className="p-4 text-center text-[13px] text-white/70">
            타완료된 진행 건은 상세를 열 수 없습니다.
          </div>
          <MobileListingDetailFooterDock>
            <button
              type="button"
              onClick={onClose}
              className={MOBILE_GLASS_BTN}
            >
              닫기
            </button>
          </MobileListingDetailFooterDock>
        </div>
      </div>
    );
  }

  const origin = resolveOriginListingForStoreTransferMatch(matchRow, allItems);
  const merged = origin ? { ...origin, ...matchRow, isMatchHistory: true } : { ...matchRow, isMatchHistory: true };
  const display = enrichItemForStoreListingCard(merged);
  const isFinal = isStoreTransferFinalDoneStatus(status);
  const isProgressDone = status === STORE_TRANSFER_MH_STATUS.PROGRESS_DONE;

  return (
    <div className="fixed inset-0 z-[240] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
      <div className={MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS}>
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-bold text-white">부동산 진행 상세</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
            <X size={18} />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto p-3">
          <StoreListingCard
            item={display}
            isMatching={status === '매칭중'}
            isWaiting={status === '매칭확정' || isProgressDone || isFinal}
          />
          {isFinal || isProgressDone ? (
            <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center">
              <span
                className={`rotate-[-14deg] rounded-lg border-2 px-4 py-2 text-[16px] font-black tracking-wider ${
                  isFinal
                    ? 'border-violet-300/90 bg-violet-600/85 text-white'
                    : 'border-amber-300/90 bg-amber-600/85 text-white'
                }`}
              >
                {isFinal ? '최종완료' : '진행완료'}
              </span>
            </div>
          ) : null}
        </div>
        <MobileListingDetailFooterDock>
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} ${onOpenMatchChat && !isFinal && !isProgressDone ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {onOpenMatchChat && !isFinal && !isProgressDone ? (
              <button
                type="button"
                onClick={onOpenMatchChat}
                className={MOBILE_GLASS_BTN_VIOLET}
              >
                <MessageSquare size={16} />
                매칭 채팅
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className={MOBILE_GLASS_BTN}
            >
              닫기
            </button>
          </div>
        </MobileListingDetailFooterDock>
      </div>
    </div>
  );
};

export default StoreMatchHistoryDetailModal;
