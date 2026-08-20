/**
 * 구직매칭 상세 UI Facade — components/gujik 매칭 상세 전용.
 */
export {
  buildGujikOriginListingCardForMatchDetail,
  buildGujikOwnerMatchDetailListingCard,
  resolveGujikMatchViewerParticipantRole,
} from '../gujikMatchUi';

export {
  findOriginListing,
  gujikMhPairRowIds,
  resolveGujikMhSyncPatchForRow,
  resolveGujikMhApplicantSnapshot,
  resolveGujikMhApplicantSnapshot as resolveRecruitMhApplicantSnapshot,
} from '../gujikMhRows';

export {
  buildGujikMatchDetailMapProps,
  type GujikMatchDetailMapProps,
  type GujikMatchDetailMapPropsInput,
} from '../gujikMatchMap';
