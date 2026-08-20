/**
 * 네이버 지도 슬롯 공통 높이 — 구직 매칭신청확인(MatchRouteMap 기본)과 동일
 */
export const ILKKUN_MAP_SLOT_HEIGHT = '350px';

/**
 * 윈도 resize 는 핀치·주소창 등으로 잦게 울릴 수 있어 길게,
 * 회전(orientation) 은 짧게 — idle relayout 만 스케줄 (JobLocationMap 등 공통)
 */
export const MAP_WINDOW_RESIZE_RELAYOUT_DEBOUNCE_MS = 1100;
export const MAP_ORIENTATION_RELAYOUT_DEBOUNCE_MS = 450;
