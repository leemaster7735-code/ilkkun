/**
 * 일당 카테고리 필터 — 일당 전용 CategoryFilterBar
 */
import React, { memo } from 'react';
import DailyCategoryFilterBar from './ui/DailyCategoryFilterBar';
import { DAILY_PAGE_ACCENT } from './dailyPageAccent';

export type DailyCategoryFilterProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
};

function DailyCategoryFilterInner({ selectedCategory, onSelectCategory }: DailyCategoryFilterProps) {
  return (
    <DailyCategoryFilterBar
      selectedCategory={selectedCategory}
      onSelectCategory={onSelectCategory}
      chipActiveClass={DAILY_PAGE_ACCENT.chipActive}
    />
  );
}

export default memo(DailyCategoryFilterInner);
