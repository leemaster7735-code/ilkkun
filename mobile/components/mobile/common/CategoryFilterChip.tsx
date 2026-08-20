import React, { memo, useCallback, useContext } from 'react';
import type { LucideIcon } from 'lucide-react';
import { HorizontalScrollGestureContext } from './HorizontalDragScroll';

export type CategoryFilterChipProps = {
  label: string;
  active: boolean;
  onSelect: (label: string) => void;
  value?: string;
  icon?: LucideIcon;
  chipActiveClass: string;
  chipIdleClass?: string;
};

const DEFAULT_IDLE = 'bg-white/5 border-white/10 text-white/40';

/**
 * 분야·매칭분류 등 가로 칩 — 스크롤 중 클릭 오동작 방지 + memo 로 불필요 리렌더 절감.
 */
function CategoryFilterChipInner({
  label,
  active,
  onSelect,
  value,
  icon: Icon,
  chipActiveClass,
  chipIdleClass = DEFAULT_IDLE,
}: CategoryFilterChipProps) {
  const gesture = useContext(HorizontalScrollGestureContext);
  const selectValue = value ?? label;

  const handleClick = useCallback(() => {
    if (gesture?.wasRecentScroll()) return;
    onSelect(selectValue);
  }, [gesture, onSelect, selectValue]);

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
        active ? chipActiveClass : chipIdleClass
      }`}
    >
      {Icon ? <Icon size={10} aria-hidden className="mr-0.5 inline" /> : null}
      {label}
    </button>
  );
}

const CategoryFilterChip = memo(CategoryFilterChipInner);
CategoryFilterChip.displayName = 'CategoryFilterChip';

export default CategoryFilterChip;
