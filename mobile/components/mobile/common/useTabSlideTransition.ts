import { useRef } from 'react';

export type TabSlideTransition = {
  /** 콘텐츠 래퍼에 적용할 애니메이션 클래스 (탭 전환 시에만 변경) */
  className: string;
  /** React key — 값이 바뀌면 재마운트되어 애니메이션이 재생된다 */
  slideKey: string;
};

/**
 * 메뉴 3탭(목록·매칭·채팅) 등 좌우 전환을 부드럽게.
 * 활성 인덱스가 증가하면 오른쪽에서, 감소하면 왼쪽에서 슬라이드-인.
 *
 * className 은 **탭 인덱스가 바뀌는 렌더에서만** 갱신하고 그 외 재렌더(카운트다운 등)에서는
 * 그대로 유지한다. 덕분에 같은 탭에서 초당 재렌더가 일어나도 애니메이션이 재생되지 않는다.
 * transform/opacity 만 사용해 GPU 친화적.
 */
export function useTabSlideTransition(activeIndex: number): TabSlideTransition {
  const prevRef = useRef(activeIndex);
  const classRef = useRef('menu-tab-fade');

  if (activeIndex !== prevRef.current) {
    const dir = activeIndex > prevRef.current ? 1 : -1;
    classRef.current = dir > 0 ? 'menu-tab-slide-right' : 'menu-tab-slide-left';
    prevRef.current = activeIndex;
  }

  return { className: classRef.current, slideKey: String(activeIndex) };
}
