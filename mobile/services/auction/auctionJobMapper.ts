import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';

function resolveAuctionListingAddress(row: Record<string, unknown>): string {
  return String(row.address || row.addressListSummary || '').trim();
}

function resolveAuctionListingImage(row: Record<string, unknown>): string {
  const extra = Array.isArray(row.storeExtraPhotos) ? row.storeExtraPhotos : [];
  const firstExtra = extra.find((p) => typeof p === 'string' && String(p).trim());
  return String(
    row.storeMainPhoto ||
      row.sellerStorePhoto ||
      row.listingImage ||
      row.image ||
      firstExtra ||
      '',
  ).trim();
}

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '상품판매',
  resolveAddress: resolveAuctionListingAddress,
  resolveRegistrantImage: resolveAuctionListingImage,
});
