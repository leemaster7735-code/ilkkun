/** 상품판매 전용 — 목록 갱신 신호 */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('auction', '상품판매');

export const auctionMenuListRefresh = api;

export const notifyAuctionListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeAuctionListRefresh = api.subscribeListRefresh;
export const notifyJobsListRefresh = notifyAuctionListRefresh;
