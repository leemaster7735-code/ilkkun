import { createMenuWriteMapper } from '../menuIsolation/createMenuWriteMapper';

/** 부동산 원글 전용 — 계약·면적·금액·점포 사진만. 상품경매·구인 스키마 금지. */
function storeExtraFields(data: Record<string, unknown>): Record<string, unknown> {
  return {
    tradeName: data.tradeName,
    storeName: data.storeName,
    businessName: data.businessName,
    registrantStorePhone: data.registrantStorePhone,
    storeMainPhoto: data.storeMainPhoto,
    mainPhotoNote: data.mainPhotoNote,
    storeExtraPhotos: data.storeExtraPhotos,
    storeExtraPhotoNotes: data.storeExtraPhotoNotes,
    storeDeliveryNote: data.storeDeliveryNote,
    storeListingTitle: data.storeListingTitle,
    storeContractType: data.storeContractType,
    storeLeaseType: data.storeLeaseType,
    storeAreaM2: data.storeAreaM2,
    storeAreaPyeong: data.storeAreaPyeong,
    storeGasType: data.storeGasType,
    storeKeyMoney: data.storeKeyMoney,
    storeKeyMoneyNegotiable: data.storeKeyMoneyNegotiable,
    storeSaleAmount: data.storeSaleAmount,
    storeLoanAmount: data.storeLoanAmount,
    storeManagementFee: data.storeManagementFee,
    storeJeonseDeposit: data.storeJeonseDeposit,
    storeDeposit: data.storeDeposit,
    storeMonthlyRent: data.storeMonthlyRent,
    adStartDate: data.adStartDate,
    adEndDate: data.adEndDate,
  };
}

export const { mapFrontendToBackend } = createMenuWriteMapper({
  pageLabel: '부동산',
  categoryFallback: '부동산',
  forceType: 'posting',
  extraFields: storeExtraFields,
});
