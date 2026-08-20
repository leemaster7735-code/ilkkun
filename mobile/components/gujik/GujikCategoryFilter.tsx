/**
 * 구직 카테고리 필터 — 구직 전용 CategoryFilterBar
 */
import React, { memo } from 'react';
import GujikCategoryFilterBar from './ui/GujikCategoryFilterBar';
import { GUJIK_PAGE_ACCENT } from './gujikPageAccent';

export type GujikCategoryFilterProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
};

function GujikCategoryFilterInner({ selectedCategory, onSelectCategory }: GujikCategoryFilterProps) {
  return (
    <GujikCategoryFilterBar
      selectedCategory={selectedCategory}
      onSelectCategory={onSelectCategory}
      chipActiveClass={GUJIK_PAGE_ACCENT.chipActive}
    />
  );
}

const GujikCategoryFilter = memo(GujikCategoryFilterInner);
export default GujikCategoryFilter;
