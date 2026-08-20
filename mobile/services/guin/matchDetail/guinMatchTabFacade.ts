/**
 * 구인매칭 ??MH 카드 UI Facade.
 */
export {
  findOriginListing,
  guinMhPairBaseId,
  guinMhPairRowIds,
  isRecruitMatchHistoryApplicant,
  isRecruitMatchHistoryListRow,
  isRecruitMatchLostToOther,
  isRecruitMatchQuotaClosed,
  mergeRecruitMhDisplaySnapshotsFromPrev,
  pickGuinMhHandshakeSyncFields,
  resolveOriginListingForRecruit,
  resolveRecruitOriginListingSnapshot,
  upsertRecruitMatchHistoryInList,
} from '.././guinMhRows';

export { resolveGuinMatchViewerParticipantRole } from '../guinMatchUi';
