import React, { memo } from 'react';
import { JOB_CATEGORIES } from '../../mobile/data/jobData';
import HorizontalDragScroll from '../../mobile/common/HorizontalDragScroll';
import CategoryFilterChip from '../../mobile/common/CategoryFilterChip';

export type GujikCategoryFilterBarProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
  chipActiveClass: string;
  chipIdleClass?: string;
  className?: string;
};

function GujikCategoryFilterBarInner({
  selectedCategory,
  onSelectCategory,
  chipActiveClass,
  chipIdleClass = 'border border-white/15 text-white/60',
  className = '',
}: GujikCategoryFilterBarProps) {
  return (
    <div className={`w-full min-w-0 max-w-full overflow-hidden ${className}`}>
      <HorizontalDragScroll ariaLabel="분야" className="gap-2 py-2 scrollbar-none" overScrollMode="never">
        <CategoryFilterChip
          label="전체"
          value="all"
          active={selectedCategory === 'all'}
          onSelect={onSelectCategory}
          chipActiveClass={chipActiveClass}
          chipIdleClass={chipIdleClass}
        />
        {JOB_CATEGORIES.map((cat) => (
          <CategoryFilterChip
            key={cat.value}
            label={cat.label}
            active={selectedCategory === cat.label}
            onSelect={onSelectCategory}
            chipActiveClass={chipActiveClass}
            chipIdleClass={chipIdleClass}
          />
        ))}
      </HorizontalDragScroll>
    </div>
  );
}

const GujikCategoryFilterBar = memo(GujikCategoryFilterBarInner);
GujikCategoryFilterBar.displayName = 'GujikCategoryFilterBar';

export default GujikCategoryFilterBar;
