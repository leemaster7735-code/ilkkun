/** 심부름 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('errand', '심부름');

export const errandMenuListRefresh = api;

export const notifyErrandListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeErrandListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyErrandListRefresh;
