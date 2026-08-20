/** 부동산 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('storeTransfer', '부동산');

export const storeTransferMenuListRefresh = api;

export const notifyStoreTransferListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeStoreTransferListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyStoreTransferListRefresh;
