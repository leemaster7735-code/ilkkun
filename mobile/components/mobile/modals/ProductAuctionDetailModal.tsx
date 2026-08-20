
import React, { useEffect, useState, memo, useCallback } from 'react';
import { X, MessageCircle, Gavel, Cog, ChevronDown } from 'lucide-react';
import { useCountdownNow } from '../../../hooks/useCountdownNow';
import { formatCurrency } from '../utils/formatter';
import { getItemId } from '../utils/itemHelpers';
import {
  isClosureAuctionSubPageTitle,
  formatAuctionCountdown,
  auctionEndOfDayMs,
  getAuctionListingStartIso,
  getAuctionListingEndIso,
  getAuctionStartDigits,
  getAuctionCurrentDigits,
  formatAuctionProductKind,
  formatAuctionMemberNoDisplay,
  formatAuctionListingDateLabel,
  getAuctionListingReceiptNo,
  CLOSURE_PRODUCT_CATEGORY,
} from '../../../utils/closureAuctionPage';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { parseJobListingRating } from '../utils/listingAuthorDisplay';
import { resolveBackendMediaUrl, appendDetailModalImageParams } from '../../../services/api/mediaUrl';
import {
  MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS,
  MOBILE_MATCH_PROGRESS_FOOTER_PANEL_CLASS,
  MOBILE_BOTTOM_ACTION_GRID,
  MOBILE_GLASS_BTN,
  MOBILE_GLASS_BTN_AMBER,
  MOBILE_GLASS_BTN_ROSE,
} from '../constants/mobileContentLayout';
import { MobileListingDetailFooterDock } from '../common/MobileListingDetailFooterDock';
import {
  MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS,
  MOBILE_TRADE_DETAIL_OVERLAY_CLASS,
  MOBILE_TRADE_DETAIL_SCROLL_CLASS,
} from '../common/mobileListingCardShell';
import {
  TradeDetailBorderBox,
  TradeDetailBorderBoxBlock,
  TradeListingDetailCard,
  TradeListingDetailHero,
  TradeListingDetailMap,
  TradeListingDetailOwnerFooter,
} from '../common/TradeListingDetailUi';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../common/listingReceiptNoDisplay';
import { shortenPropertyAddress } from '../common/storePropertyListingDisplay';
import { listingMetaGroupShell } from '../common/listingMetaChipUi';
import StoreListingCardShell from '../common/StoreListingCardShell';
import StoreListingCardHeader from '../common/StoreListingCardHeader';
import StoreContractAmountPanel from '../common/StoreContractAmountPanel';
import StoreExtraPhotoDetailSections from '../common/StoreExtraPhotoDetailSections';
import {
  STORE_DETAIL_CARD_STACK,
  STORE_REG_INNER_PANEL,
  STORE_REG_NOTE_FIELD,
  STORE_REG_PHOTO_FRAME,
  STORE_REG_SECTION_BODY,
  STORE_REG_SECTION_NUM,
  STORE_REG_SECTION_SHELL,
  STORE_REG_SECTION_SUBHEAD,
  STORE_REG_SECTION_TITLE,
} from '../common/storeListingSectionStyles';
import { useChatComposerChrome } from '../../../hooks/useChatComposerChrome';
import { AuctionMatchHistoryChatPanel } from './AuctionMatchHistoryChatPanel';
import AuctionDetailTitleBar from '../auction/ui/AuctionDetailTitleBar';

/** ?�품?�매 마감 카운?�다?�만 1�??�위 갱신 ???�위 모달·지??JobLocationMap) ?�체 리렌??방�? */
function LiveProductSaleRemainCountdownText({ adEndMs }: { adEndMs: number | null }) {
  const now = useCountdownNow(adEndMs != null);
  const line = adEndMs != null ? formatAuctionCountdown(adEndMs, now) : '-';
  return (
    <p className="text-[13px] font-black text-amber-50 font-mono tabular-nums leading-snug">{line}</p>
  );
}

/** 경매 매칭·진행 하단 — 가로 풀 2열 */
const auctionMatchFooterBtn = MOBILE_GLASS_BTN;

const MatchHistoryAuctionWithdrawFooter = memo(function MatchHistoryAuctionWithdrawFooter({
  auctionEndMs,
  listingId,
  viewerHasAuctionBid,
  canWithdrawAuction,
  isAuthenticated,
  item,
  listPageTitle,
  onOpenTradeChat,
  onClose,
  onAuctionWithdraw,
}: {
  auctionEndMs: number | null;
  listingId: string | number;
  viewerHasAuctionBid: boolean;
  canWithdrawAuction: boolean;
  isAuthenticated: boolean;
  item: any;
  listPageTitle: string;
  onOpenTradeChat?: (payload: { item: any; listPageTitle: string }) => void;
  onClose: () => void;
  onAuctionWithdraw?: (listingId: string | number) => void;
}) {
  const now = useCountdownNow(auctionEndMs != null);
  const auctionClosed =
    auctionEndMs != null && formatAuctionCountdown(auctionEndMs, now) === '마감됨';

  if (!viewerHasAuctionBid) return null;

  return (
    <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                showAppAlert('로그인 후 이용해 주세요.');
                return;
              }
              onOpenTradeChat?.({ item, listPageTitle });
              onClose();
            }}
            className={`${auctionMatchFooterBtn} ${MOBILE_GLASS_BTN_AMBER}`}
          >
            <MessageCircle size={14} strokeWidth={2.25} />
            메시지 보내기          </button>
          {onAuctionWithdraw ? (
            <button
              type="button"
              disabled={auctionClosed || !canWithdrawAuction}
              onClick={() => {
                if (!isAuthenticated) {
                  showAppAlert('로그인 후 이용해 주세요.');
                  return;
                }
                onAuctionWithdraw(listingId);
              }}
              className={`${auctionMatchFooterBtn} ${MOBILE_GLASS_BTN_ROSE} hover:bg-rose-400/[0.12] disabled:cursor-not-allowed disabled:opacity-45`}
            >
              구매취소
            </button>
          ) : (
            <div className={`${MOBILE_GLASS_BTN} cursor-not-allowed border-white/20 text-white/40`}>
              취소 불가
            </div>
          )}
    </div>
  );
});

const handoverPairBtn = MOBILE_GLASS_BTN;

const AuctionHandoverFooterBlock = memo(function AuctionHandoverFooterBlock({
  listingId,
  matchIdForHandover,
  isAuctionSellerParty,
  isAuctionWinnerParty,
  tradeDlMs,
  sellerDeliveredAt,
  buyerReceipt,
  item,
  amRow,
  isAuthenticated,
  onScrollToAuctionChat,
  onAuctionSellerMarkedDelivered,
  onAuctionSellerMarkNotDelivered,
  onAuctionBuyerMarkReceived,
  onAuctionBuyerMarkNotReceived,
  handoverActionsLocked = false,
  matchHistoryLockedParty = 'bidder',
  auctionEndMs = null,
  canWithdrawAuction = false,
  onAuctionWithdraw,
}: {
  listingId: string | number;
  matchIdForHandover: string | number;
  isAuctionSellerParty: boolean;
  isAuctionWinnerParty: boolean;
  tradeDlMs: number;
  sellerDeliveredAt: number;
  buyerReceipt: string;
  item: any;
  amRow: Record<string, unknown> | null | undefined;
  isAuthenticated?: boolean;
  /** ?�세 ?�이지 ??거래 채팅 ?�역?�로 ?�크�?(1:1 ???�동 ?�음) */
  onScrollToAuctionChat?: () => void;
  onAuctionSellerMarkedDelivered?: (listingId: string | number, matchId: string | number) => void;
  onAuctionSellerMarkNotDelivered?: (listingId: string | number, matchId: string | number) => void;
  onAuctionBuyerMarkReceived?: (listingId: string | number, matchId: string | number) => void;
  onAuctionBuyerMarkNotReceived?: (listingId: string | number, matchId: string | number) => void;
  /** ?�찰 ??진행?�역): ?�찰 ?�터?� ?�일 ?�이?�웃 ??남은시간·버튼?� 보이??비활??*/
  handoverActionsLocked?: boolean;
  /** `handoverActionsLocked`?????�찰???�록??버튼 ?�벨 구분 */
  matchHistoryLockedParty?: 'bidder' | 'seller';
  auctionEndMs?: number | null;
  canWithdrawAuction?: boolean;
  onAuctionWithdraw?: (listingId: string | number) => void;
}) {
  const now = useCountdownNow(auctionEndMs != null);

  if (handoverActionsLocked) {
    const isSellerLocked = matchHistoryLockedParty === 'seller';
    const primaryDisabledLabel = isSellerLocked ? '상품전달완료' : '상품수령완료';
    const tertiaryDisabledLabel = isSellerLocked ? '상품미전달' : '상품미수령';
    const auctionClosedLocked =
      auctionEndMs != null && formatAuctionCountdown(auctionEndMs, now) === '마감됨';
    return (
      <div className="flex w-full flex-col gap-2">
        <div className="flex items-center justify-center gap-1 rounded-lg border border-amber-500/25 bg-gradient-to-r from-black/40 via-amber-950/20 to-black/40 px-2 py-1.5 opacity-55">
          <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-amber-200/55">남은시간</span>
          <span className="font-mono text-[12px] font-black tabular-nums text-white/40">-</span>
        </div>
        <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
          <button
            type="button"
            disabled
            aria-disabled
            className={`${handoverPairBtn} cursor-not-allowed border-orange-300/40 bg-orange-400/[0.1] text-orange-50 opacity-50`}
          >
            <MessageCircle size={15} strokeWidth={2.25} />
            메시지
          </button>
          <button
            type="button"
            disabled
            aria-disabled
            className={`${handoverPairBtn} cursor-not-allowed border-sky-300/40 bg-sky-400/[0.08] text-sky-50 opacity-50`}
          >
            {primaryDisabledLabel}
          </button>
        </div>
        {!isSellerLocked ? (
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
            {onAuctionWithdraw ? (
              <button
                type="button"
                disabled={auctionClosedLocked || !canWithdrawAuction}
                onClick={() => {
                  if (!isAuthenticated) {
                    showAppAlert('로그인 후 이용해 주세요.');
                    return;
                  }
                  onAuctionWithdraw(listingId);
                }}
                className={`${auctionMatchFooterBtn} ${MOBILE_GLASS_BTN_ROSE} hover:bg-rose-400/[0.12] disabled:cursor-not-allowed disabled:opacity-45`}
              >
                구매취소
              </button>
            ) : (
              <div className={`${MOBILE_GLASS_BTN} cursor-not-allowed border-white/20 text-white/40`}>
                취소 불가
              </div>
            )}
            <button
              type="button"
              disabled
              aria-disabled
            className={`${auctionMatchFooterBtn} cursor-not-allowed ${MOBILE_GLASS_BTN_AMBER} opacity-50`}
            >
              상품미수령            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled
            className={`${MOBILE_GLASS_BTN_AMBER} cursor-not-allowed opacity-50`}
          >
            {tertiaryDisabledLabel}
          </button>
        )}
      </div>
    );
  }

  const handoverDeadlinePassed = tradeDlMs > 0 && now > tradeDlMs;
  const handoverLeftLabel =
    tradeDlMs > 0 && !handoverDeadlinePassed
      ? (() => {
          const left = Math.max(0, tradeDlMs - now);
          const h = Math.floor(left / 3600000);
          const m = Math.floor((left % 3600000) / 60000);
          const s = Math.floor((left % 60000) / 1000);
          return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        })()
      : handoverDeadlinePassed
        ? '기한 만료'
        : '';

  const tradeDone = Number((item as any).auctionTradeCompletedAt || amRow?.auctionTradeCompletedAt || 0) > 0;
  const sellerNot = !!(amRow as any)?.auctionSellerMarkNotDelivered;
  const buyerNot = !!(amRow as any)?.auctionBuyerMarkNotReceived;

  return (
    <div className="flex w-full flex-col gap-2">
      {tradeDone ? (
        <div className="rounded-xl border-2 border-amber-400/70 bg-amber-950/40 py-2 text-center">
          <span className="text-sm font-black tracking-wide text-amber-200">거래완료</span>
          <p className="mt-0.5 text-[9px] text-amber-100/70">전달·수령이 모두 확인되었습니다.</p>
        </div>
      ) : null}
      <p className="text-center text-[10px] font-bold leading-snug text-amber-200/90">
        구매 확정 시점부터 24시간 내에 전달·수령 완료해 주세요.      </p>
      {!tradeDone && (isAuctionSellerParty || isAuctionWinnerParty) ? (
        <div className="flex items-center justify-center gap-1 rounded-lg border border-amber-500/25 bg-gradient-to-r from-black/40 via-amber-950/20 to-black/40 px-2 py-1.5">
          <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-amber-200/55">남은시간</span>
          <span className="font-mono text-[12px] font-black tabular-nums text-amber-100">
            {handoverLeftLabel || '-'}
          </span>
        </div>
      ) : null}
      {handoverDeadlinePassed && !tradeDone ? (
        <p className="text-center text-[10px] text-rose-300/90">
          기한이 지나면 전달·수령 처리가 어렵습니다. 목록에서 자동 갱신될 수 있습니다.
        </p>
      ) : null}
      {isAuctionSellerParty && !handoverDeadlinePassed && !tradeDone && sellerDeliveredAt <= 0 ? (
        <div className="flex w-full flex-col gap-2">
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  showAppAlert('로그인 후 이용해 주세요.');
                  return;
                }
                onScrollToAuctionChat?.();
              }}
              className={`${handoverPairBtn} border-orange-300/40 bg-orange-400/[0.1] text-orange-50`}
            >
              <MessageCircle size={15} strokeWidth={2.25} />
              메시지
            </button>
            <button
              type="button"
              onClick={() => onAuctionSellerMarkedDelivered?.(listingId, matchIdForHandover)}
              className={`${handoverPairBtn} border-emerald-300/40 bg-emerald-400/[0.08] text-emerald-50`}
            >
              상품전달완료
            </button>
          </div>
          <button
            type="button"
            onClick={() => onAuctionSellerMarkNotDelivered?.(listingId, matchIdForHandover)}
            className={`${MOBILE_GLASS_BTN_ROSE}`}
          >
            상품미전달          </button>
        </div>
      ) : null}
      {isAuctionSellerParty && !handoverDeadlinePassed && !tradeDone && sellerDeliveredAt > 0 ? (
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              showAppAlert('로그인 후 이용해 주세요.');
              return;
            }
            onScrollToAuctionChat?.();
          }}
          className={`${handoverPairBtn} w-full border-orange-300/40 bg-orange-400/[0.1] text-orange-50`}
        >
          <MessageCircle size={15} strokeWidth={2.25} />
          메시지
        </button>
      ) : null}
      {isAuctionWinnerParty && !handoverDeadlinePassed && !tradeDone && buyerReceipt !== 'received' ? (
        <div className="flex w-full flex-col gap-2">
          <div className={`${MOBILE_BOTTOM_ACTION_GRID} grid-cols-2`}>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  showAppAlert('로그인 후 이용해 주세요.');
                  return;
                }
                onScrollToAuctionChat?.();
              }}
              className={`${handoverPairBtn} border-orange-300/40 bg-orange-400/[0.1] text-orange-50`}
            >
              <MessageCircle size={15} strokeWidth={2.25} />
              메시지
            </button>
            <button
              type="button"
              onClick={() => onAuctionBuyerMarkReceived?.(listingId, matchIdForHandover)}
              className={`${handoverPairBtn} border-sky-300/40 bg-sky-400/[0.08] text-sky-50`}
            >
              상품수령완료
            </button>
          </div>
          <button
            type="button"
            onClick={() => onAuctionBuyerMarkNotReceived?.(listingId, matchIdForHandover)}
            className={MOBILE_GLASS_BTN_AMBER}
          >
            상품미수령
          </button>
        </div>
      ) : null}
      {isAuctionWinnerParty && !handoverDeadlinePassed && !tradeDone && buyerReceipt === 'received' ? (
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              showAppAlert('로그인 후 이용해 주세요.');
              return;
            }
            onScrollToAuctionChat?.();
          }}
          className={`${handoverPairBtn} w-full border-orange-300/40 bg-orange-400/[0.1] text-orange-50`}
        >
          <MessageCircle size={15} strokeWidth={2.25} />
          메시지
        </button>
      ) : null}
      {sellerDeliveredAt > 0 ||
      buyerReceipt === 'not_received' ||
      buyerReceipt === 'received' ||
      sellerNot ||
      buyerNot ||
      tradeDone ? (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {sellerDeliveredAt > 0 ? (
            <div className="min-w-[4.5rem] rounded-lg border-2 border-emerald-500/60 bg-emerald-950/40 px-2.5 py-1.5 text-center">
              <span className="text-[10px] font-black text-emerald-200">전달완료</span>
            </div>
          ) : null}
          {sellerNot ? (
            <div className="min-w-[4.5rem] rounded-lg border-2 border-rose-500/60 bg-rose-950/35 px-2.5 py-1.5 text-center">
              <span className="text-[10px] font-black text-rose-200">미전달</span>
            </div>
          ) : null}
          {buyerReceipt === 'received' || tradeDone ? (
            <div className="min-w-[4.5rem] rounded-lg border-2 border-sky-500/60 bg-sky-950/35 px-2.5 py-1.5 text-center">
              <span className="text-[10px] font-black text-sky-100">수령완료</span>
            </div>
          ) : null}
          {buyerReceipt === 'not_received' || buyerNot ? (
            <div className="min-w-[4.5rem] rounded-lg border-2 border-amber-500/60 bg-amber-950/35 px-2.5 py-1.5 text-center">
              <span className="text-[10px] font-black text-amber-200">미수령</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

interface ProductAuctionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: any;
  /** 목록 ?�이지 ?�목 ???�업?�품?�서 ?�었????category ?�락 건도 ?�업?�품 ?�세�?고정 */
  listPageTitle?: string;
  userName: string;
  isMyPost: boolean;
  isAuthenticated?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  /** ?�??글: 1:1 채팅 ??���??�동 */
  onOpenTradeChat?: (payload: { item: any; listPageTitle: string }) => void;
  /** ?�록?? ?�약�??�시 ?��? */
  onTradeReservedChange?: (listingId: string | number, tradeReserved: boolean) => void;
  /** @deprecated 경매 ?�찰 ???�품?�매 ?�환 ??미사??*/
  onAuctionParticipate?: (
    listingId: string | number,
    newCurrentPriceDigits: string,
    nextParticipantCount: number,
    extra?: { instantWin?: boolean },
  ) => void;
  /** ?�찰 ?�력???�는 참여??로컬 ?�??기�?) */
  viewerHasAuctionBid?: boolean;
  /** ?�재가가 ???�찰보다 ?�을 ?�만 참여 ?�제 가??*/
  canWithdrawAuction?: boolean;
  onAuctionWithdraw?: (listingId: string | number) => void;
  /** true: 진행?�역?�서 ???�품경매 ?�세 ??메시지·?�품경매 취소�??�단???�시 (목록 ?�세?�서??미표?? */
  fromMatchHistory?: boolean;
  /** 진행?�역?�서 ?�찰 건을 ?�었???�의 매칭 ???�달·?�령 ?�태 ?�기?? */
  auctionMatchRow?: any | null;
  onAuctionSellerMarkedDelivered?: (listingId: string | number, matchId: string | number) => void;
  onAuctionSellerMarkNotDelivered?: (listingId: string | number, matchId: string | number) => void;
  onAuctionBuyerMarkNotReceived?: (listingId: string | number, matchId: string | number) => void;
  onAuctionBuyerMarkReceived?: (listingId: string | number, matchId: string | number) => void;
  /** 목록 items ?�서 ?�기?�된 ?�재가 ?�자�??�시�??�시?? */
  closureLiveCurrentDigits?: string;
  viewerUserId?: string;
}

/** 진행?�역·참여 중·아�??�찰 거래 ?�계 ?�님 ???�찰 ?�터?� ?�일 ?�이?�웃(비활?? */
function shouldShowMatchHistoryHandoverLocked(
  fromMatchHistory: boolean,
  isClosureProduct: boolean,
  isHandoverSoldCtx: boolean,
  isMyPost: boolean,
  viewerHasAuctionBid: boolean,
  amRow: Record<string, unknown> | null | undefined,
  matchIdForHandover: string | number | null,
): boolean {
  return (
    fromMatchHistory &&
    isClosureProduct &&
    !isHandoverSoldCtx &&
    !isMyPost &&
    viewerHasAuctionBid &&
    !!amRow &&
    matchIdForHandover != null
  );
}

const ProductAuctionDetailModal: React.FC<ProductAuctionDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  listPageTitle = '',
  userName,
  isMyPost,
  isAuthenticated = false,
  onEdit,
  onDelete,
  onOpenTradeChat,
  onTradeReservedChange,
  onAuctionParticipate,
  viewerHasAuctionBid = false,
  canWithdrawAuction = false,
  onAuctionWithdraw,
  fromMatchHistory = false,
  auctionMatchRow = null,
  onAuctionSellerMarkedDelivered,
  onAuctionSellerMarkNotDelivered,
  onAuctionBuyerMarkNotReceived,
  onAuctionBuyerMarkReceived,
  closureLiveCurrentDigits = '',
  viewerUserId = '',
}) => {
  const chatComposerChrome = useChatComposerChrome(isOpen && !!item && fromMatchHistory);
  const [matchHistoryBottomCollapsed, setMatchHistoryBottomCollapsed] = useState(false);
  const scrollToAuctionMatchChat = useCallback(() => {
    document.getElementById('ilkkun-auction-match-chat')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  if (!isOpen || !item) return null;

  const listingId = getItemId(item);

  const isClosureProduct = true;
  const isStoreLeaseDetail = false;
  const detailTitle = '상품판매 상세';

  const closureSellerName =
    String(item.sellerStoreName || item.storeName || item.businessName || '-').trim() || '-';
  const closureProductName = String(item.productName || item.name || '-').trim() || '-';
  const closureDesc = String(item.message || item.comment || '').trim() || '-';
  const closureRow = item as Record<string, unknown>;
  const auctionStartIso = getAuctionListingStartIso(closureRow);
  const auctionEndIso = getAuctionListingEndIso(closureRow);
  const auctionStartLabel = formatAuctionListingDateLabel(auctionStartIso);
  const auctionEndLabel = formatAuctionListingDateLabel(auctionEndIso);
  const listingReceiptNo = getAuctionListingReceiptNo(closureRow);
  const salePriceDigits = getAuctionStartDigits(closureRow);
  const purchasePriceDigits = String((closureRow as { auctionInstantPrice?: unknown }).auctionInstantPrice ?? '').replace(
    /\D/g,
    '',
  );
  const salePriceDisplay = salePriceDigits ? formatCurrency(salePriceDigits) : '-';
  const purchasePriceDisplay = purchasePriceDigits ? formatCurrency(purchasePriceDigits) : '-';
  const adEndMs = auctionEndIso ? auctionEndOfDayMs(auctionEndIso) : null;
  const purchaseInProgress =
    typeof closureRow.auctionParticipantCount === 'number' &&
    Number.isFinite(closureRow.auctionParticipantCount) &&
    closureRow.auctionParticipantCount > 0;

  const amRow = auctionMatchRow as Record<string, unknown> | null | undefined;
  const normParty = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
  const isHandoverSoldCtx =
    isClosureProduct &&
    fromMatchHistory &&
    !!amRow &&
    amRow.auctionOutcome === 'sold' &&
    !amRow.auctionAutoDeliveryUnsold;
  const sellerPartyKey = normParty(String(item.sellerStoreName || item.name || ''));
  const winnerPartyKey = normParty(String(amRow?.auctionWinnerName || amRow?.matchRequesterName || ''));
  const mePartyKey = normParty(userName);
  const isAuctionSellerParty = sellerPartyKey !== '' && sellerPartyKey === mePartyKey;
  const isAuctionWinnerParty = winnerPartyKey !== '' && winnerPartyKey === mePartyKey;
  const soldAtMsHandover = Number(amRow?.auctionSoldAt || (item as any).auctionSoldAt || 0);
  const tradeDlMs =
    Number(amRow?.auctionTradeDeadlineAt || (item as any).auctionTradeDeadlineAt || 0) ||
    (soldAtMsHandover ? soldAtMsHandover + 24 * 3600000 : 0);
  const sellerDeliveredAt = Math.max(
    Number((item as any).auctionSellerDeliveredAt || 0),
    Number(amRow?.auctionSellerDeliveredAt || 0),
  );
  const buyerReceipt = String(
    (item as any).auctionBuyerReceiptStatus || amRow?.auctionBuyerReceiptStatus || '',
  ).trim();
  const matchIdForHandover = amRow ? getItemId(amRow as any) : null;
  const showMatchHistoryHandoverLocked = shouldShowMatchHistoryHandoverLocked(
    fromMatchHistory,
    isClosureProduct,
    isHandoverSoldCtx,
    isMyPost,
    viewerHasAuctionBid,
    amRow,
    matchIdForHandover,
  );
  const showMatchHistorySellerLocked =
    fromMatchHistory &&
    isClosureProduct &&
    isMyPost &&
    !isHandoverSoldCtx &&
    !!amRow &&
    matchIdForHandover != null;
  const closureCreated = item.createdAt
    ? new Date(item.createdAt)
    : item.date
      ? new Date(`${item.date}T12:00:00`)
      : null;
  const closureCreatedLabel =
    closureCreated && !isNaN(closureCreated.getTime())
      ? `${closureCreated.toLocaleDateString('ko-KR')} ${closureCreated.toLocaleTimeString('ko-KR', {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : '-';

  const formatMemberNoDisplay = formatAuctionMemberNoDisplay;

  const fmt = (v: string | number | null | undefined) =>
    v != null && String(v).trim() !== '' && String(v) !== '협의'
      ? formatCurrency(String(v).replace(/\D/g, ''))
      : String(v) === '협의'
        ? '협의'
        : '-';
  const hasVal = (v: string | number | null | undefined) => v != null && String(v).trim() !== '';
  const contractType = item.storeContractType || item.storeLeaseType;
  const gas = item.storeGasType;
  const keyMoneyVal = item.storeKeyMoneyNegotiable ? '협의' : item.storeKeyMoney;

  const contractAmts: { label: string; val: string }[] = [];
  if (contractType === '매매' && hasVal(item.storeSaleAmount)) contractAmts.push({ label: '매매', val: fmt(item.storeSaleAmount) });
  if (hasVal(item.storeJeonseDeposit)) contractAmts.push({ label: '전세', val: fmt(item.storeJeonseDeposit) });
  if (hasVal(item.storeDeposit)) contractAmts.push({ label: '보증금', val: fmt(item.storeDeposit) });
  if (hasVal(item.storeMonthlyRent)) contractAmts.push({ label: '월세', val: fmt(item.storeMonthlyRent) });
  const keyMoney = (hasVal(keyMoneyVal) || keyMoneyVal === '협의') ? fmt(keyMoneyVal) : null;
  const mgmtFee = hasVal(item.storeManagementFee) ? fmt(item.storeManagementFee) : null;

  const mainImage = isClosureProduct ? item.image || item.storeMainPhoto : item.storeMainPhoto || item.image;
  const extraPhotos = Array.isArray(item.storeExtraPhotos) ? item.storeExtraPhotos.filter(Boolean) : [];
  const extraPhotoNotes = Array.isArray(item.storeExtraPhotoNotes) ? item.storeExtraPhotoNotes : [];
  /**
   * 채팅 ?�력 ?�커?????�단 ?�션 블록�??��?.
   * 진행?�역 ?�기 치브론�? ??�� ?�어, ?�커??블러마다 ?�이가 바뀌며 ?�크롤이 ?��?   * 거래 메시지 ?�널 ?�단(?�력�????�면 밖으�?밀리는 ?�상??막음.
   */
  const footerDockOpen = !chatComposerChrome.chromeHidden;

  const toSafeDisplaySrc = (src: string) => appendDetailModalImageParams(String(src || ''));

  const closureListingImageUrl = mainImage
    ? toSafeDisplaySrc(String(resolveBackendMediaUrl(String(mainImage)) || mainImage))
    : '';
  const closureMemberNo = formatMemberNoDisplay((item as any).sellerMemberNo ?? (item as any).memberNo);
  const closureAddressShort = shortenPropertyAddress(item.address) || undefined;
  const mainPhotoNote = String((item as any).mainPhotoNote || '').trim();
  const showAdPeriod = auctionStartLabel !== '-' || auctionEndLabel !== '-';
  const showSellerLine = !!(closureProductName && closureSellerName && closureSellerName !== '-');
  const contractAmounts = [
    { label: '판매가격', value: salePriceDisplay },
    ...(purchasePriceDisplay !== '-' ? [{ label: '상품구입가격', value: purchasePriceDisplay }] : []),
  ];
  const productMetaStrip = (
    <div className={`${listingMetaGroupShell} mt-2 w-full min-w-0 max-w-full`}>
      <div className="flex w-full min-w-0 max-w-full items-stretch gap-1">
        <div className="min-w-0 flex-1 basis-0 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-1 text-center">
          <p className="text-[9px] font-bold text-white/45 mb-0.5 text-center">상품유형</p>
          <p className="text-[11px] font-bold text-cyan-300 truncate leading-snug text-center">
            {formatAuctionProductKind((item as any).auctionProductKind)}
          </p>
        </div>
      </div>
    </div>
  );

  const hasFooterDock =
    (isMyPost && !fromMatchHistory && listingId != null) ||
    (footerDockOpen && !isMyPost && listingId != null && !isClosureProduct) ||
    fromMatchHistory;
  const scrollClass = hasFooterDock
    ? `${MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS} w-full min-w-0 max-w-full flex-1`
    : `${MOBILE_TRADE_DETAIL_SCROLL_CLASS} w-full min-w-0 max-w-full flex-1`;

  const matchHistoryFooterPanel = (
    <div className={`${MOBILE_MATCH_PROGRESS_FOOTER_PANEL_CLASS} space-y-2`}>
      {footerDockOpen &&
        showMatchHistoryHandoverLocked &&
        listingId != null &&
        matchIdForHandover != null && (
          <AuctionHandoverFooterBlock
            handoverActionsLocked
            matchHistoryLockedParty="bidder"
            auctionEndMs={adEndMs}
            canWithdrawAuction={canWithdrawAuction}
            onAuctionWithdraw={onAuctionWithdraw}
            listingId={listingId}
            matchIdForHandover={matchIdForHandover}
            isAuctionSellerParty={false}
            isAuctionWinnerParty={false}
            tradeDlMs={0}
            sellerDeliveredAt={0}
            buyerReceipt=""
            item={item}
            amRow={amRow}
            isAuthenticated={isAuthenticated}
            onScrollToAuctionChat={scrollToAuctionMatchChat}
            onAuctionSellerMarkedDelivered={onAuctionSellerMarkedDelivered}
            onAuctionSellerMarkNotDelivered={onAuctionSellerMarkNotDelivered}
            onAuctionBuyerMarkReceived={onAuctionBuyerMarkReceived}
            onAuctionBuyerMarkNotReceived={onAuctionBuyerMarkNotReceived}
          />
        )}

      {footerDockOpen &&
        showMatchHistorySellerLocked &&
        listingId != null &&
        matchIdForHandover != null && (
          <AuctionHandoverFooterBlock
            handoverActionsLocked
            matchHistoryLockedParty="seller"
            listingId={listingId}
            matchIdForHandover={matchIdForHandover}
            isAuctionSellerParty
            isAuctionWinnerParty={false}
            tradeDlMs={0}
            sellerDeliveredAt={0}
            buyerReceipt=""
            item={item}
            amRow={amRow}
            isAuthenticated={isAuthenticated}
            onScrollToAuctionChat={scrollToAuctionMatchChat}
            onAuctionSellerMarkedDelivered={onAuctionSellerMarkedDelivered}
            onAuctionSellerMarkNotDelivered={onAuctionSellerMarkNotDelivered}
            onAuctionBuyerMarkReceived={onAuctionBuyerMarkReceived}
            onAuctionBuyerMarkNotReceived={onAuctionBuyerMarkNotReceived}
          />
        )}

      {footerDockOpen &&
        isHandoverSoldCtx &&
        listingId != null &&
        matchIdForHandover != null &&
        (isAuctionSellerParty || isAuctionWinnerParty) && (
          <AuctionHandoverFooterBlock
            listingId={listingId}
            matchIdForHandover={matchIdForHandover}
            isAuctionSellerParty={isAuctionSellerParty}
            isAuctionWinnerParty={isAuctionWinnerParty}
            tradeDlMs={tradeDlMs}
            sellerDeliveredAt={sellerDeliveredAt}
            buyerReceipt={buyerReceipt}
            item={item}
            amRow={amRow}
            isAuthenticated={isAuthenticated}
            onScrollToAuctionChat={scrollToAuctionMatchChat}
            onAuctionSellerMarkedDelivered={onAuctionSellerMarkedDelivered}
            onAuctionSellerMarkNotDelivered={onAuctionSellerMarkNotDelivered}
            onAuctionBuyerMarkReceived={onAuctionBuyerMarkReceived}
            onAuctionBuyerMarkNotReceived={onAuctionBuyerMarkNotReceived}
          />
        )}

      {footerDockOpen &&
        !isMyPost &&
        listingId != null &&
        isClosureProduct &&
        !isHandoverSoldCtx &&
        (viewerHasAuctionBid || canWithdrawAuction) &&
        !showMatchHistoryHandoverLocked &&
        !showMatchHistorySellerLocked && (
          <MatchHistoryAuctionWithdrawFooter
            auctionEndMs={adEndMs}
            listingId={listingId}
            viewerHasAuctionBid={viewerHasAuctionBid}
            canWithdrawAuction={canWithdrawAuction}
            isAuthenticated={isAuthenticated}
            item={item}
            listPageTitle={listPageTitle}
            onOpenTradeChat={onOpenTradeChat}
            onClose={onClose}
            onAuctionWithdraw={onAuctionWithdraw}
          />
        )}

      {footerDockOpen && !isMyPost && listingId != null && !isClosureProduct ? (
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              showAppAlert('로그인 후 이용해 주세요.');
              return;
            }
            onOpenTradeChat?.({ item, listPageTitle });
            onClose();
          }}
          className={`${MOBILE_GLASS_BTN_AMBER}`}
        >
          <MessageCircle size={18} />
          메시지 보내기
        </button>
      ) : null}
    </div>
  );

  return (
    <div className={MOBILE_TRADE_DETAIL_OVERLAY_CLASS} role="dialog" aria-modal="true" aria-label={detailTitle}>
        <AuctionDetailTitleBar title={detailTitle} onBack={onClose} />

        <div className={scrollClass}>
        {isClosureProduct ? (
          <>
            <div className={STORE_DETAIL_CARD_STACK}>
              <StoreListingCardShell>
                <StoreListingCardHeader
                  imageUrl={closureListingImageUrl}
                  rawImageUrl
                  displayTitle={closureProductName}
                  sellerName={closureSellerName}
                  showSellerLine={showSellerLine}
                  memberNo={closureMemberNo}
                  memberNoKind="company"
                  receiptNo={listingReceiptNo}
                  rating={parseJobListingRating(item as Record<string, unknown>)}
                  fuelType=""
                  areaPyeong={null}
                  contractType=""
                  addressShort={closureAddressShort}
                  showUrgent={!!item.isUrgent}
                  size="detail"
                  metaStrip={productMetaStrip}
                />
                <StoreContractAmountPanel
                  amounts={contractAmounts}
                  size="detail"
                  className="mt-3 w-full min-w-0 max-w-full"
                />
              </StoreListingCardShell>

              {showAdPeriod ? (
                <div className={STORE_REG_SECTION_SHELL}>
                  <div className={STORE_REG_SECTION_SUBHEAD}>
                    <span className={STORE_REG_SECTION_NUM}>4</span>
                    <span className={STORE_REG_SECTION_TITLE}>등록 기간</span>
                  </div>
                  <div className={STORE_REG_SECTION_BODY}>
                    <p className="text-[13px] font-semibold text-white/90 tabular-nums">
                      {auctionStartLabel} ~ {auctionEndLabel}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className={STORE_REG_SECTION_SHELL}>
                <div className={STORE_REG_SECTION_SUBHEAD}>
                  <span className={STORE_REG_SECTION_NUM}>1</span>
                  <span className={STORE_REG_SECTION_TITLE}>대표 상품사진</span>
                </div>
                <div className={STORE_REG_SECTION_BODY}>
                  {mainImage ? (
                    <div className="w-full min-w-0 max-w-full space-y-2">
                      <div className={STORE_REG_PHOTO_FRAME}>
                        <img
                          src={toSafeDisplaySrc(String(mainImage))}
                          alt={closureProductName}
                          className="block h-full w-full object-cover object-center ilk-sharp-media"
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      {mainPhotoNote ? (
                        <div className={`${STORE_REG_INNER_PANEL} p-3 border-white/50 bg-black/20`}>
                          <label className="mb-1 block text-[10px] text-white/60">대표 사진 설명</label>
                          <div
                            className={`${STORE_REG_NOTE_FIELD} whitespace-pre-wrap break-words text-white`}
                          >
                            {mainPhotoNote}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-[12px] text-white/40">등록된 사진 없음</p>
                  )}
                </div>
              </div>

              <StoreExtraPhotoDetailSections
                photos={extraPhotos.slice(0, 4)}
                notes={extraPhotoNotes}
                sectionTitle="상품사진 추가 (최대 4장)"
                sectionNum={3}
              />

              <div className={STORE_REG_SECTION_SHELL}>
                <div className={STORE_REG_SECTION_SUBHEAD}>
                  <span className={STORE_REG_SECTION_NUM}>5</span>
                  <span className={STORE_REG_SECTION_TITLE}>상품 정보</span>
                </div>
                <div className={STORE_REG_SECTION_BODY}>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <TradeDetailBorderBox
                      label="상품유형"
                      value={formatAuctionProductKind((item as any).auctionProductKind)}
                    />
                    <TradeDetailBorderBox label="상품명" value={closureProductName} />
                    <TradeDetailBorderBox label="등록일시" value={closureCreatedLabel} />
                  </div>
                </div>
              </div>

              <div className={STORE_REG_SECTION_SHELL}>
                <div className={STORE_REG_SECTION_SUBHEAD}>
                  <span className={STORE_REG_SECTION_TITLE}>광고 노출</span>
                </div>
                <div className={STORE_REG_SECTION_BODY}>
                  <LiveProductSaleRemainCountdownText adEndMs={adEndMs} />
                </div>
              </div>

              {closureDesc !== '-' ? (
                <div className={STORE_REG_SECTION_SHELL}>
                  <div className={STORE_REG_SECTION_SUBHEAD}>
                    <span className={STORE_REG_SECTION_NUM}>6</span>
                    <span className={`${STORE_REG_SECTION_TITLE} text-yellow-300/95`}>상품 설명</span>
                  </div>
                  <div className={STORE_REG_SECTION_BODY}>
                    <p className="text-[13px] leading-relaxed text-white/88 whitespace-pre-wrap break-words">
                      {closureDesc}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            <TradeListingDetailMap address={String(item.address || '')} chrome="listingDetail" />

            {fromMatchHistory &&
            isHandoverSoldCtx &&
            matchIdForHandover != null &&
            (isAuctionSellerParty || isAuctionWinnerParty) ? (
              <div
                id="ilkkun-auction-match-chat"
                className="mt-3 w-full min-w-0 scroll-mt-[min(6rem,18vh)]"
              >
                <AuctionMatchHistoryChatPanel
                  matchId={matchIdForHandover}
                  userName={userName}
                  viewerUserId={viewerUserId}
                  heightPx={380}
                  onComposerFocus={chatComposerChrome.onComposerFocus}
                  onComposerBlur={chatComposerChrome.onComposerBlur}
                />
              </div>
            ) : null}

          </>
        ) : (
          <>
            <TradeListingDetailCard>
              <TradeListingDetailHero
                imageUrl={mainImage ? toSafeDisplaySrc(mainImage) : undefined}
                imageAlt={String(item.name || '')}
                title={String(item.name || '').trim() || '—'}
                isUrgent={!!item.isUrgent}
                idBlock={
                  <ListingMemberNoLines
                    kind="company"
                    memberNo={formatMemberNoDisplay((item as any).memberNo ?? (item as any).authorMemberNo)}
                  />
                }
                addressLine={shortenPropertyAddress(item.address) || undefined}
                rating={parseJobListingRating(item as Record<string, unknown>)}
              />

              {mainImage ? (
                <div className="mb-2 space-y-3">
                  <div className="aspect-video w-full overflow-hidden rounded-xl bg-slate-800">
                    <img src={toSafeDisplaySrc(mainImage)} alt="" className="h-full w-full object-cover" />
                  </div>
                  <TradeDetailBorderBoxBlock label="점포승계 설명" value={item.storeDeliveryNote} />
                  {extraPhotos.map((src: string, idx: number) => (
                    <div key={idx} className="space-y-2">
                      <div className="aspect-video w-full overflow-hidden rounded-xl bg-slate-800">
                        <img src={toSafeDisplaySrc(src)} alt="" className="h-full w-full object-cover" />
                      </div>
                      <TradeDetailBorderBoxBlock label={`사진${idx + 1} 설명`} value={extraPhotoNotes[idx]} />
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="mb-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <TradeDetailBorderBox label="연료유형" value={gas} />
                <TradeDetailBorderBox
                  label="면적"
                  value={`${item.storeAreaM2 ?? '-'}m² (${item.storeAreaPyeong ?? '-'}평)`}
                />
                <TradeDetailBorderBox label="계약유형" value={contractType} />
                <TradeDetailBorderBox
                  label="매매금액"
                  value={hasVal(item.storeSaleAmount) ? fmt(item.storeSaleAmount) : ''}
                />
                <TradeDetailBorderBox label="권리금금액" value={keyMoney} />
                <TradeDetailBorderBox
                  label="보증금금액"
                  value={hasVal(item.storeDeposit) ? fmt(item.storeDeposit) : ''}
                />
                <TradeDetailBorderBox
                  label="세부금액"
                  value={hasVal(item.storeMonthlyRent) ? fmt(item.storeMonthlyRent) : ''}
                />
                <TradeDetailBorderBox label="관리비금액" value={mgmtFee} />
              </div>
            </TradeListingDetailCard>

            <TradeListingDetailMap address={String(item.address || '')} />

          </>
        )}

        {isMyPost && !isClosureProduct && onTradeReservedChange && listingId != null && (
          <div className="px-4 py-3 border-t border-white/45 bg-slate-950/40">
            <p className="text-[10px] font-bold text-white/45 mb-2 tracking-wide">거래 상태 (목록·채팅 주제에 표시)</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onTradeReservedChange(listingId, false)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                  !item.tradeReserved
                    ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/5 border-white/45 text-white/45'
                }`}
              >
                {isStoreLeaseDetail ? '임대료' : '매매가'}
              </button>
              <button
                type="button"
                onClick={() => onTradeReservedChange(listingId, true)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                  item.tradeReserved
                    ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
                    : 'bg-white/5 border-white/45 text-white/45'
                }`}
              >
                예약됨
              </button>
            </div>
          </div>
        )}
        </div>

        {fromMatchHistory ? (
          <MobileListingDetailFooterDock className="gap-0 !pt-0">
            <button
              type="button"
              onClick={() => setMatchHistoryBottomCollapsed((v) => !v)}
              aria-label={matchHistoryBottomCollapsed ? '하단 메뉴 펼치기' : '하단 메뉴 접기'}
              className={MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS}
            >
              <ChevronDown
                size={19}
                strokeWidth={2.5}
                className={`text-amber-200/95 transition-transform duration-300 ease-out ${
                  matchHistoryBottomCollapsed ? 'rotate-180' : 'rotate-0'
                }`}
                aria-hidden
              />
            </button>
            <div
              className={`-mt-0.5 grid w-full shrink-0 transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                matchHistoryBottomCollapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
              }`}
            >
              <div className="overflow-hidden">{matchHistoryFooterPanel}</div>
            </div>
          </MobileListingDetailFooterDock>
        ) : null}

        {isMyPost && !fromMatchHistory && listingId != null ? (
          <MobileListingDetailFooterDock
            notice={
              isClosureProduct && purchaseInProgress ? (
                <p className="text-[10px] font-bold tracking-wide text-white/45">
                  구매신청 진행 중일 때는 수정·삭제할 수 없습니다
                </p>
              ) : undefined
            }
          >
            <TradeListingDetailOwnerFooter
              embedded
              onClose={onClose}
              onEdit={onEdit}
              onDelete={onDelete}
              editDisabled={isClosureProduct && purchaseInProgress}
              deleteDisabled={isClosureProduct && purchaseInProgress}
              editDisabledReason="구매신청 진행 중"
              deleteDisabledReason="구매신청 진행 중"
            />
          </MobileListingDetailFooterDock>
        ) : null}

        {footerDockOpen && !isMyPost && listingId != null && !isClosureProduct && !fromMatchHistory ? (
          <MobileListingDetailFooterDock>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  showAppAlert('로그인 후 이용해 주세요.');
                  return;
                }
                onOpenTradeChat?.({ item, listPageTitle });
                onClose();
              }}
              className={`${MOBILE_GLASS_BTN_AMBER}`}
            >
              <MessageCircle size={18} />
              메시지 보내기
            </button>
          </MobileListingDetailFooterDock>
        ) : null}
    </div>
  );
};

export default ProductAuctionDetailModal;
