/**
 * 상품경매 매칭내역 상세 — RecruitMatchHistoryDetailModal 미사용.
 */
import React from 'react';
import { MessageSquare, X } from 'lucide-react';
import { MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS, MOBILE_BOTTOM_ACTION_GRID, MOBILE_GLASS_BTN, MOBILE_GLASS_BTN_VIOLET } from '../../constants/mobileContentLayout';
import { MobileListingDetailFooterDock } from '../../common/MobileListingDetailFooterDock';
import ProductAuctionCard from '../ui/ProductAuctionCard';
import { resolveOriginListingForAuctionMatch } from '../../../../services/auction/auctionMatchHelpers';

export type AuctionMatchHistoryDetailModalProps = {
  isOpen: boolean;
  matchRow: Record<string, unknown> | null;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  onClose: () => void;
  onOpenMatchChat?: () => void;
};

const AuctionMatchHistoryDetailModal: React.FC<AuctionMatchHistoryDetailModalProps> = ({
  isOpen,
  matchRow,
  allItems = [],
  onClose,
  onOpenMatchChat,
}) => {
  if (!isOpen || !matchRow) return null;
  const origin = resolveOriginListingForAuctionMatch(matchRow, allItems);
  const display = origin ? { ...origin, ...matchRow, isMatchHistory: true } : { ...matchRow, isMatchHistory: true };
  const status = String((matchRow as { status?: string }).status || '').trim();

  return (
    <div className="fixed inset-0 z-[240] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
      <div className={MOBILE_BOTTOM_SHEET_MODAL_SHELL_CLASS}>
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-bold text-white">상품판매 매칭 상세</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <ProductAuctionCard item={display} isMatching={status === '매칭중'} isWaiting={status === '매칭확정'} />
        </div>
        <MobileListingDetailFooterDock>
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} ${onOpenMatchChat ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {onOpenMatchChat ? (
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

export default AuctionMatchHistoryDetailModal;
