/**
 * 아르바이트 카테고리 필터 — 아르바이트 전용 CategoryFilterBar
 */
import React, { memo } from 'react';
import AlbaCategoryFilterBar from './ui/AlbaCategoryFilterBar';
import { ALBA_PAGE_ACCENT } from './albaPageAccent';

export type AlbaCategoryFilterProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
};

function AlbaCategoryFilterInner({ selectedCategory, onSelectCategory }: AlbaCategoryFilterProps) {
  return (
    <AlbaCategoryFilterBar
      selectedCategory={selectedCategory}
      onSelectCategory={onSelectCategory}
      chipActiveClass={ALBA_PAGE_ACCENT.chipActive}
    />
  );
}

export default memo(AlbaCategoryFilterInner);
