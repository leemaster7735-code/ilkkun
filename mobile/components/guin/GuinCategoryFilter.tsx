/**
 * 구인 카테고리 필터 — GuinCategoryFilterBar 래퍼
 */
import React, { memo } from 'react';
import GuinCategoryFilterBar from './ui/GuinCategoryFilterBar';
import { GUIN_LIST_PAGE_ACCENT } from './guinPageAccent';

export type GuinCategoryFilterProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
};

function GuinCategoryFilterInner({
  selectedCategory,
  onSelectCategory,
}: GuinCategoryFilterProps) {
  const chipActive = GUIN_LIST_PAGE_ACCENT.chipActive || 'bg-blue-500 text-white';
  return (
    <GuinCategoryFilterBar
      selectedCategory={selectedCategory}
      onSelectCategory={onSelectCategory}
      chipActiveClass={chipActive}
    />
  );
}

const GuinCategoryFilter = memo(GuinCategoryFilterInner);
GuinCategoryFilter.displayName = 'GuinCategoryFilter';

export default GuinCategoryFilter;
