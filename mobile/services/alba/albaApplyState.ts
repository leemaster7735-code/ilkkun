import { createMenuApplyState } from '../menuIsolation/createMenuApplyState';
import { isAlbaMatchHistoryCancelled } from './albaCancelledMatchHistory';
import { isJobDeletedLocally } from './albaDeletedJobs';
import {
  ALBA_CANCELLED_STATUSES,
  ALBA_PENDING_APPLICATION_STATUSES,
} from './albaUiCanonical';

const api = createMenuApplyState({
  labels: { idle: '아르바이트매칭', inProgress: '아르바이트매칭 진행중' },
  pendingStatuses: ALBA_PENDING_APPLICATION_STATUSES,
  cancelledStatuses: ALBA_CANCELLED_STATUSES,
  isCancelledMh: isAlbaMatchHistoryCancelled,
  isDeletedLocally: isJobDeletedLocally,
});

export const getListingApplyLabels = api.getListingApplyLabels;
export const hasUserPendingApplicationForOrigin = api.hasUserPendingApplicationForOrigin;
export const resolveListingApplyButtonState = api.resolveListingApplyButtonState;
