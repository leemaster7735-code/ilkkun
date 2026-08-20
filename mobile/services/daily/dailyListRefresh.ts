/** 일당 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('daily', '일당');

export const notifyDailyListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeDailyListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyDailyListRefresh;
