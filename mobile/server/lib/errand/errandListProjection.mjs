/**
 * 심부름 목록 API — JSONB body 에서 카드·필터에 필요한 키만 투영 (대용량 필드 제외).
 */

/** @type {readonly string[]} */
export const ERRAND_LIST_BODY_KEYS = [
  'id',
  'type',
  'category',
  'page',
  'matchSourcePage',
  'status',
  'errandStatus',
  'name',
  'userName',
  'userId',
  'authorUserId',
  'authorLoginId',
  'authorAccountType',
  'title',
  'errandTitle',
  'message',
  'comment',
  'address',
  'errandDepartureRoad',
  'errandDepartureDetail',
  'errandDestinationRoad',
  'errandDestinationDetail',
  'errandDepartureLat',
  'errandDepartureLng',
  'errandDestinationLat',
  'errandDestinationLng',
  'errandDepartureZonecode',
  'errandDestinationZonecode',
  'errandTaskStartDate',
  'errandTaskEndDate',
  'errandTaskTimeAmPm',
  'errandTaskTimeHour',
  'errandTaskTimeMinute',
  'errandReservation',
  'errandPriceDigits',
  'errandCurrentOfferDigits',
  'errandApplicantSuggestedDigits',
  'errandApplyCount',
  'errandPosterOfferCount',
  'errandRunnerOfferCount',
  'payAmount',
  'payType',
  'listingReceiptNo',
  'listingReceivedAt',
  'memberNo',
  'authorMemberNo',
  'storeName',
  'businessName',
  'tradeName',
  'image',
  'storeMainPhoto',
  'isUrgent',
  'isDeleted',
  'isMatchHistory',
  'createdAt',
  'updatedAt',
  'employmentType',
];

/** SQL: jsonb_build_object('k1', body->'k1', ...) */
export function errandListBodyJsonbProjectionSql() {
  const pairs = ERRAND_LIST_BODY_KEYS.map((k) => `'${k}', body->'${k}'`).join(', ');
  return `jsonb_strip_nulls(jsonb_build_object(${pairs}))`;
}

export const ERRAND_LIST_DEFAULT_LIMIT = 20;
export const ERRAND_LIST_MAX_LIMIT = 50;
