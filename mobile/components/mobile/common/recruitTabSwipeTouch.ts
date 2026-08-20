/** 가로 분야 칩 스크롤 영역 — 탭 스와이프와 충돌 방지 */
export const RECRUIT_HORIZONTAL_FILTER_SELECTOR = '.ilkkun-horizontal-drag-scroll';

export function isTouchOnRecruitHorizontalFilter(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(RECRUIT_HORIZONTAL_FILTER_SELECTOR));
}
