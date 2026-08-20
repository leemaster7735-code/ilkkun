import { createMenuWriteMapper } from '../menuIsolation/createMenuWriteMapper';
import {
  CLOSURE_AUCTION_PAGE_TITLE,
  CLOSURE_PRODUCT_CATEGORY,
} from '../../utils/closureAuctionPage';

const AUCTION_FIELD_KEYS = [
  'auctionCurrentPrice',
  'auctionInstantPrice',
  'auctionParticipantCount',
  'auctionOutcome',
  'auctionSoldAt',
  'auctionTradeDeadlineAt',
  'auctionWinnerName',
  'auctionFinalBidDigits',
  'auctionAutoDeliveryUnsold',
  'auctionProductKind',
  'auctionSellerDeliveredAt',
  'auctionBuyerReceiptStatus',
  'auctionTradeCompletedAt',
  'tradeReserved',
] as const;

function pickDefined(
  data: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (k in data) out[k] = data[k];
  }
  return out;
}

/** PATCH/POST body — 상품판매 전용 필드 */
export function mapAuctionFieldsToBackend(data: Record<string, unknown>): Record<string, unknown> {
  return pickDefined(data, AUCTION_FIELD_KEYS);
}

function auctionExtraFields(data: Record<string, unknown>): Record<string, unknown> {
  return {
    productName: data.productName,
    sellerStoreName: data.sellerStoreName,
    sellerMemberNo: data.sellerMemberNo,
    sellerStorePhoto: data.sellerStorePhoto,
    storeMainPhoto: data.storeMainPhoto,
    mainPhotoNote: data.mainPhotoNote,
    storeExtraPhotos: data.storeExtraPhotos,
    storeExtraPhotoNotes: data.storeExtraPhotoNotes,
    storeDeliveryNote: data.storeDeliveryNote,
    storeListingTitle: data.storeListingTitle,
    adStartDate: data.adStartDate,
    adEndDate: data.adEndDate,
    ...mapAuctionFieldsToBackend(data),
  };
}

export const { mapFrontendToBackend } = createMenuWriteMapper({
  pageLabel: CLOSURE_AUCTION_PAGE_TITLE,
  categoryFallback: CLOSURE_PRODUCT_CATEGORY,
  forceType: 'posting',
  extraFields: auctionExtraFields,
});
