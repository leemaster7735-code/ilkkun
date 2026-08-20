/** 아르바이트 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('alba', '아르바이트');

export const notifyAlbaListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeAlbaListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyAlbaListRefresh;
