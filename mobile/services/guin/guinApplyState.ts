import { createMenuApplyState } from '../menuIsolation/createMenuApplyState';
import { isGuinMatchHistoryCancelled } from './guinCancelledMatchHistory';
import { isJobDeletedLocally } from './guinDeletedJobs';
import {
  GUIN_CANCELLED_STATUSES,
  GUIN_PENDING_APPLICATION_STATUSES,
} from './guinUiCanonical';

const api = createMenuApplyState({
  labels: { idle: '구인매칭', inProgress: '구인매칭 진행중' },
  pendingStatuses: GUIN_PENDING_APPLICATION_STATUSES,
  cancelledStatuses: GUIN_CANCELLED_STATUSES,
  isCancelledMh: isGuinMatchHistoryCancelled,
  isDeletedLocally: isJobDeletedLocally,
});

export const getListingApplyLabels = api.getListingApplyLabels;
export const hasUserPendingApplicationForOrigin = api.hasUserPendingApplicationForOrigin;
export const resolveListingApplyButtonState = api.resolveListingApplyButtonState;
