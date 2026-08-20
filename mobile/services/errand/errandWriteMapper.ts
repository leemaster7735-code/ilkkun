import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  errandMatchHistoryStatusForBackendWrite,
} from '@ilkkun/errand-rules';
import { createMenuWriteMapper } from '../menuIsolation/createMenuWriteMapper';

const ERRAND_FIELD_KEYS = [
  'errandPriceDigits',
  'errandCurrentOfferDigits',
  'errandApplicantSuggestedDigits',
  'errandStatus',
  'errandDeadlineAt',
  'errandMatchRequestedAt',
  'errandPosterOfferCount',
  'errandRunnerOfferCount',
  'errandTitle',
  'errandDepartureRoad',
  'errandDepartureDetail',
  'errandDestinationRoad',
  'errandDestinationDetail',
  'errandTaskStartDate',
  'errandTaskEndDate',
  'errandTaskTimeAmPm',
  'errandTaskTimeHour',
  'errandTaskTimeMinute',
  'errandListingDeadlineAt',
  'errandListingDeadlineDate',
  'errandListingDeadlineTimeAmPm',
  'errandListingDeadlineTimeHour',
  'errandListingDeadlineTimeMinute',
  'errandListingExpiredAt',
  'errandReservation',
  'errandDepartureLat',
  'errandDepartureLng',
  'errandDestinationLat',
  'errandDestinationLng',
  'errandDepartureZonecode',
  'errandDestinationZonecode',
] as const;

const ERRAND_MH_EXTRA_WRITE_KEYS = [
  'matchRequesterMemberNo',
  'matchRequesterPhone',
  'matchRequesterEmail',
  'matchRequesterAddress',
  'matchRequesterAge',
  'matchRequesterLoginId',
  'matchOriginAuthorName',
  'matchOriginAuthorUserId',
  'matchOriginAuthorMemberNo',
  'matchOriginAuthorAccountType',
  'errandApplyPointHoldId',
  'errandApplyPointHoldAmount',
  'matchFeeChargeId',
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

/** PATCH/POST body — 심부름 전용 필드 */
export function mapErrandFieldsToBackend(data: Record<string, unknown>): Record<string, unknown> {
  return pickDefined(data, ERRAND_FIELD_KEYS);
}

function errandExtraFields(data: Record<string, unknown>): Record<string, unknown> {
  return {
    employmentType: data.employmentType || ERRAND_CATEGORY_CANONICAL,
    ...mapErrandFieldsToBackend(data),
    ...pickDefined(data, ERRAND_MH_EXTRA_WRITE_KEYS),
  };
}

export const { mapFrontendToBackend } = createMenuWriteMapper({
  pageLabel: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  categoryFallback: ERRAND_CATEGORY_CANONICAL,
  extraFields: errandExtraFields,
  resolveStatus: (data) => errandMatchHistoryStatusForBackendWrite(data),
});
