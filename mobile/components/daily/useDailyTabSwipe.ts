import { useCallback, useRef } from 'react';
import type { DailyTabId } from './dailyTabNav';
import { dailyTabByOffset } from './dailyTabNav';
import { isTouchOnRecruitHorizontalFilter } from '../mobile/common/recruitTabSwipeTouch';

const SWIPE_MIN_PX = 48;
/** 수평 스와이프로 인정할 최소 비율 (|dx| / |dy|) */
const SWIPE_HORIZONTAL_RATIO = 1.25;

type UseGuinTabSwipeOpts = {
  activeTab: DailyTabId;
  onChange: (tab: DailyTabId) => void;
  /** false — 상세·채팅 풀스크린 등에서 스와이프 비활성 */
  enabled?: boolean;
};

/**
 * 화면 터치 스와이프 — 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭.
 * 세로 스크롤(|dy| 우세)은 무시해 목록 스크롤과 충돌하지 않게 함.
 */
export function useDailyTabSwipe({ activeTab, onChange, enabled = true }: UseGuinTabSwipeOpts) {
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

      // 왼쪽 스와이프(dx<0) → 다음 탭 / 오른쪽 스와이프(dx>0) → 이전 탭
      if (dx < 0) {
        onChange(dailyTabByOffset(activeTab, 1));
      } else {
        onChange(dailyTabByOffset(activeTab, -1));
      }
    },
    [activeTab, enabled, onChange],
  );

  return { onTouchStart, onTouchEnd };
}
