import { createMenuApplyState } from '../menuIsolation/createMenuApplyState';
import { isErrandMatchHistoryCancelled } from './errandCancelledMatchHistory';
import { isJobDeletedLocally } from './errandDeletedJobs';
import { getErrandOriginListingId } from './errandOriginListingId';

const ERRAND_PENDING = new Set([
  '확정대기',
  '매칭중',
  '일정협의중',
  '매칭확정',
]);
const ERRAND_CANCELLED = new Set(['매칭취소', '취소']);

const api = createMenuApplyState({
  labels: { idle: '심부름상세', inProgress: '심부름상세 진행중' },
  pendingStatuses: ERRAND_PENDING,
  cancelledStatuses: ERRAND_CANCELLED,
  isCancelledMh: isErrandMatchHistoryCancelled,
  isDeletedLocally: isJobDeletedLocally,
  originIdFromNonMh: getErrandOriginListingId,
});

export const getListingApplyLabels = api.getListingApplyLabels;
export const hasUserPendingApplicationForOrigin = api.hasUserPendingApplicationForOrigin;
export const resolveListingApplyButtonState = api.resolveListingApplyButtonState;
