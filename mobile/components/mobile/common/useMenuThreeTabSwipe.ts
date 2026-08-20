import { useCallback, useRef } from 'react';
import type { MenuThreeTabId } from './menuThreeTabNav';
import { menuThreeTabByOffset } from './menuThreeTabNav';
import { isTouchOnRecruitHorizontalFilter } from './recruitTabSwipeTouch';

const SWIPE_MIN_PX = 48;
const SWIPE_HORIZONTAL_RATIO = 1.25;

type UseMenuThreeTabSwipeOpts = {
  activeTab: MenuThreeTabId;
  onChange: (tab: MenuThreeTabId) => void;
  enabled?: boolean;
};

/** 3탭 메뉴(목록·진행·채팅) 좌우 스와이프 전환 */
export function useMenuThreeTabSwipe({
  activeTab,
  onChange,
  enabled = true,
}: UseMenuThreeTabSwipeOpts) {
  const startX = useRef(0);
  const startY = useRef(0);
  const skipSwipeRef = useRef(false);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled) return;
      skipSwipeRef.current = isTouchOnRecruitHorizontalFilter(e.target);
      if (skipSwipeRef.current) return;
      const t = e.touches[0];
      if (!t) return;
      startX.current = t.clientX;
      startY.current = t.clientY;
    },
    [enabled],
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || skipSwipeRef.current) {
        skipSwipeRef.current = false;
        return;
      }
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - startX.current;
      const dy = t.clientY - startY.current;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < SWIPE_MIN_PX) return;
      if (ady > 0 && adx / ady < SWIPE_HORIZONTAL_RATIO) return;

      if (dx < 0) {
        onChange(menuThreeTabByOffset(activeTab, 1));
      } else {
        onChange(menuThreeTabByOffset(activeTab, -1));
      }
    },
    [activeTab, enabled, onChange],
  );

  return { onTouchStart, onTouchEnd };
}
