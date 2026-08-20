/** 구직 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('gujik', '구직');

export const notifyGujikListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeGujikListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyGujikListRefresh;
