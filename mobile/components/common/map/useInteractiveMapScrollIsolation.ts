import { useEffect, type RefObject } from 'react';

const SCROLL_LOCK_CLASS = 'ilkkun-map-scroll-locked';

/**
 * 스크롤 부모(touch-pan-y)가 지도 드래그를 가로채는 문제 완화.
 *
 * - capture + stopPropagation 금지: Naver 타일/문서 리스너까지 끊겨 pan 만 죽고 zoom 만 남는 증상
 * - touchstart 시 부모 overflow/touch-action 잠금
 * - 잠긴 부모의 touchmove 만 preventDefault (지도 호스트에는 손대지 않음)
 */
export function useInteractiveMapScrollIsolation(
  hostRef: RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  useEffect(() => {
    if (!enabled) return;
    const host = hostRef.current;
    if (!host) return;

    let scrollEl: HTMLElement | null = null;
    let prevOverflow = '';
    let prevTouchAction = '';
    let prevOverscroll = '';
    let prevClassHadLock = false;

    const findScrollParent = (): HTMLElement | null => {
      let cur: HTMLElement | null = host.parentElement;
      while (cur) {
        const style = window.getComputedStyle(cur);
        const oy = style.overflowY;
        if (
          oy === 'auto' ||
          oy === 'scroll' ||
          oy === 'overlay' ||
          cur.classList.contains('touch-pan-y') ||
          cur.classList.contains('overscroll-y-contain')
        ) {
          return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    };

    const onParentTouchMove = (e: TouchEvent) => {
      if (!scrollEl) return;
      if (e.cancelable) e.preventDefault();
    };

    const unlock = () => {
      if (!scrollEl) return;
      scrollEl.removeEventListener('touchmove', onParentTouchMove);
      scrollEl.style.overflow = prevOverflow;
      scrollEl.style.touchAction = prevTouchAction;
      scrollEl.style.overscrollBehavior = prevOverscroll;
      if (!prevClassHadLock) scrollEl.classList.remove(SCROLL_LOCK_CLASS);
      scrollEl = null;
    };

    const onStart = () => {
      if (scrollEl) return;
      const parent = findScrollParent();
      if (!parent) return;
      scrollEl = parent;
      prevOverflow = parent.style.overflow;
      prevTouchAction = parent.style.touchAction;
      prevOverscroll = parent.style.overscrollBehavior;
      prevClassHadLock = parent.classList.contains(SCROLL_LOCK_CLASS);
      parent.style.overflow = 'hidden';
      parent.style.touchAction = 'none';
      parent.style.overscrollBehavior = 'none';
      parent.classList.add(SCROLL_LOCK_CLASS);
      /** 부모 스크롤만 막고, 지도(호스트) 터치 전파는 유지 */
      parent.addEventListener('touchmove', onParentTouchMove, { passive: false, capture: true });
    };

    const bubble: AddEventListenerOptions = { capture: false, passive: true };
    host.addEventListener('touchstart', onStart, bubble);
    host.addEventListener('touchend', unlock, bubble);
    host.addEventListener('touchcancel', unlock, bubble);

    return () => {
      unlock();
      host.removeEventListener('touchstart', onStart, false);
      host.removeEventListener('touchend', unlock, false);
      host.removeEventListener('touchcancel', unlock, false);
    };
  }, [enabled, hostRef]);
}
