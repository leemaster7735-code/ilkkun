/** 구인 전용 — 목록 갱신 신호 (다른 메뉴와 채널 분리) */
import { createMenuListRefresh } from '../menuIsolation/createMenuListRefresh';

const api = createMenuListRefresh('guin', '구인');

export const guinMenuListRefresh = api;

export const GUIN_LIST_REFRESH_EVENT = api.EVENT_NAME;
export const notifyGuinListRefresh = api.notifyListRefresh;
export const safeNotifyJobsListRefresh = api.safeNotifyListRefresh;
export const subscribeGuinListRefresh = api.subscribeListRefresh;

/** 레거시 이름 호환 — 구인 서비스 내부에서만 사용 */
export const notifyJobsListRefresh = notifyGuinListRefresh;
