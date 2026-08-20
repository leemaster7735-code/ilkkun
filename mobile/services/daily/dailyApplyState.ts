import { createMenuApplyState } from '../menuIsolation/createMenuApplyState';
import { isDailyMatchHistoryCancelled } from './dailyCancelledMatchHistory';
import { isJobDeletedLocally } from './dailyDeletedJobs';
import {
  DAILY_CANCELLED_STATUSES,
  DAILY_PENDING_APPLICATION_STATUSES,
} from './dailyUiCanonical';

const api = createMenuApplyState({
  labels: { idle: '일당매칭', inProgress: '일당매칭 진행중' },
  pendingStatuses: DAILY_PENDING_APPLICATION_STATUSES,
  cancelledStatuses: DAILY_CANCELLED_STATUSES,
  isCancelledMh: isDailyMatchHistoryCancelled,
  isDeletedLocally: isJobDeletedLocally,
});

export const getListingApplyLabels = api.getListingApplyLabels;
export const hasUserPendingApplicationForOrigin = api.hasUserPendingApplicationForOrigin;
export const resolveListingApplyButtonState = api.resolveListingApplyButtonState;
