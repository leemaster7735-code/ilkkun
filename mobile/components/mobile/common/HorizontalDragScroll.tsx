import React, {
  createContext,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';

/** RN ScrollView/FlatList prop 대응 — Capacitor WebView CSS·터치 */
export type HorizontalDragScrollProps = {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  /** @deprecated content-visibility 는 WebView 가로 scrollWidth 계산을 깨뜨려 미사용 */
  removeClippedSubviews?: boolean;
  /** RN overScrollMode="never" — 가로 오버스크롤 바운스 억제 */
  overScrollMode?: 'never' | 'auto';
  /** RN keyboardShouldPersistTaps="handled" */
  keyboardShouldPersistTaps?: 'handled' | 'always' | 'never';
};

export type HorizontalScrollGestureApi = {
  wasRecentScroll: () => boolean;
};

export const HorizontalScrollGestureContext =
  createContext<HorizontalScrollGestureApi | null>(null);

/** 스크롤 멈춘 뒤 칩 오클릭 방지 — 시작·진행 중에는 터치/스크롤을 막지 않음 */
const SCROLL_END_DEBOUNCE_MS = 50;
const SCROLL_CLICK_GUARD_MS = 50;

/**
 * 가로 칩·탭 줄 — Capacitor WebView: touch-action pan-x + -webkit-overflow-scrolling touch.
 * (JS touchmove preventDefault 는 네이티브 가로 스크롤과 충돌하므로 사용하지 않음)
 */
const HorizontalDragScroll = forwardRef<HTMLDivElement, HorizontalDragScrollProps>(
  function HorizontalDragScroll(
    {
      children,
      className = '',
      ariaLabel,
      overScrollMode = 'never',
      keyboardShouldPersistTaps = 'handled',
    },
    forwardedRef,
  ) {
    const ref = useRef<HTMLDivElement>(null);
    useImperativeHandle(forwardedRef, () => ref.current as HTMLDivElement);

    const dragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });
    const isScrollingRef = useRef(false);
    const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const recentScrollAtRef = useRef(0);

    const scheduleScrollEnded = useCallback(() => {
      isScrollingRef.current = true;
      if (scrollEndTimerRef.current != null) {
        clearTimeout(scrollEndTimerRef.current);
      }
      scrollEndTimerRef.current = setTimeout(() => {
        isScrollingRef.current = false;
        recentScrollAtRef.current = Date.now();
        scrollEndTimerRef.current = null;
      }, SCROLL_END_DEBOUNCE_MS);
    }, []);

    const wasRecentScroll = useCallback(() => {
      if (isScrollingRef.current) return true;
      return Date.now() - recentScrollAtRef.current < SCROLL_CLICK_GUARD_MS;
    }, []);

    const gestureApi = useMemo(
      () => ({
        wasRecentScroll,
      }),
      [wasRecentScroll],
    );

    useEffect(
      () => () => {
        if (scrollEndTimerRef.current != null) {
          clearTimeout(scrollEndTimerRef.current);
        }
      },
      [],
    );

    const preferNativeScrollRef = useRef(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window),
    );

    const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      if (preferNativeScrollRef.current) return;
      const el = ref.current;
      if (!el || e.button !== 0) return;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        scrollLeft: el.scrollLeft,
        moved: false,
      };
      el.setPointerCapture(e.pointerId);
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active || !ref.current) return;
      const dx = e.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 4) dragRef.current.moved = true;
      ref.current.scrollLeft = dragRef.current.scrollLeft - dx;
    }, []);

    const endDrag = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const moved = dragRef.current.moved;
        dragRef.current.active = false;
        try {
          ref.current?.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        if (moved) scheduleScrollEnded();
      },
      [scheduleScrollEnded],
    );

    const onWheel = useCallback(
      (e: React.WheelEvent<HTMLDivElement>) => {
        const el = ref.current;
        if (!el) return;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          el.scrollLeft += e.deltaX;
          scheduleScrollEnded();
          e.preventDefault();
          return;
        }
        if (e.shiftKey && Math.abs(e.deltaY) > 0) {
          el.scrollLeft += e.deltaY;
          scheduleScrollEnded();
          e.preventDefault();
        }
      },
      [scheduleScrollEnded],
    );

    const onScroll = useCallback(() => {
      scheduleScrollEnded();
    }, [scheduleScrollEnded]);

    const isolateTouch = useCallback((e: React.TouchEvent) => {
      e.stopPropagation();
    }, []);

    const overscrollClass =
      overScrollMode === 'never'
        ? 'overscroll-x-none [overscroll-behavior-x:none] [overscroll-behavior-y:contain]'
        : 'overscroll-x-contain';

    const tapModeAttr =
      keyboardShouldPersistTaps === 'handled'
        ? 'handled'
        : keyboardShouldPersistTaps;

    return (
      <HorizontalScrollGestureContext.Provider value={gestureApi}>
        <div
          ref={ref}
          role="region"
          aria-label={ariaLabel}
          data-keyboard-taps={tapModeAttr}
          className={`ilkkun-horizontal-drag-scroll flex w-full max-w-full min-w-0 flex-nowrap cursor-grab gap-1.5 overflow-x-auto overflow-y-hidden pb-0.5 scrollbar-hide active:cursor-grabbing ${overscrollClass} ${className}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onTouchStart={isolateTouch}
          onTouchEnd={isolateTouch}
          onWheel={onWheel}
          onScroll={onScroll}
        >
          {children}
        </div>
      </HorizontalScrollGestureContext.Provider>
    );
  },
);

export default HorizontalDragScroll;
