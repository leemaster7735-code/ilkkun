/**
 * 아르바이트 매칭 상세 UI Facade — components/alba 매칭 상세 전용.
 */
export {
  buildAlbaOriginListingCardForMatchDetail,
  buildAlbaOwnerMatchDetailListingCard,
  resolveAlbaMatchViewerParticipantRole,
} from '../albaMatchUi';

export {
  findOriginListing,
  albaMhPairRowIds,
  resolveAlbaMhSyncPatchForRow,
  resolveAlbaMhApplicantSnapshot,
  resolveAlbaMhApplicantSnapshot as resolveRecruitMhApplicantSnapshot,
} from '../albaMhRows';

export {
  buildAlbaMatchDetailMapProps,
  type AlbaMatchDetailMapProps,
  type AlbaMatchDetailMapPropsInput,
} from '../albaMatchMap';
