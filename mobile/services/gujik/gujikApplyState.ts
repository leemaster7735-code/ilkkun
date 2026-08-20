import { createMenuApplyState } from '../menuIsolation/createMenuApplyState';
import { isGujikMatchHistoryCancelled } from './gujikCancelledMatchHistory';
import { isJobDeletedLocally } from './gujikDeletedJobs';
import {
  SEEKER_CANCELLED_STATUSES,
  SEEKER_PENDING_APPLICATION_STATUSES,
} from './gujikUiCanonical';

const api = createMenuApplyState({
  labels: { idle: '구직매칭', inProgress: '구직매칭 진행중' },
  pendingStatuses: SEEKER_PENDING_APPLICATION_STATUSES,
  cancelledStatuses: SEEKER_CANCELLED_STATUSES,
  isCancelledMh: isGujikMatchHistoryCancelled,
  isDeletedLocally: isJobDeletedLocally,
});

export const getListingApplyLabels = api.getListingApplyLabels;
export const hasUserPendingApplicationForOrigin = api.hasUserPendingApplicationForOrigin;
export const resolveListingApplyButtonState = api.resolveListingApplyButtonState;
