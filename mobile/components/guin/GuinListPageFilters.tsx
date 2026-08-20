/**
 * 구인 목록 상단 필터 — 구인 전용 (전체 분야 · 시/도 · 시/군/구)
 */
import React from 'react';
import { GUIN_LIST_PAGE_ACCENT } from './guinPageAccent';
import GuinCategoryFilter from './GuinCategoryFilter';
import { MOBILE_LIST_PAGE_FILTER_INNER } from '../mobile/common/mobileListingCardShell';
import ListPageAddressFilterRow from '../mobile/common/ListPageAddressFilterRow';

export type GuinListPageFiltersProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
  addrSido: string;
  addrGungu: string;
  onAddrSidoChange: (sido: string) => void;
  onAddrGunguChange: (gungu: string) => void;
};

const GuinListPageFilters: React.FC<GuinListPageFiltersProps> = ({
  selectedCategory,
  onSelectCategory,
  addrSido,
  addrGungu,
  onAddrSidoChange,
  onAddrGunguChange,
}) => {
  const selectBorder = GUIN_LIST_PAGE_ACCENT.selectBorder || 'border-blue-500/15 focus:border-blue-400';
  const selectIcon = GUIN_LIST_PAGE_ACCENT.icon || 'text-blue-300';

  return (
    <>
      <div className="px-3">
        <GuinCategoryFilter
          selectedCategory={selectedCategory}
          onSelectCategory={onSelectCategory}
        />
      </div>
      <div className={MOBILE_LIST_PAGE_FILTER_INNER}>
        <ListPageAddressFilterRow
          addrSido={addrSido}
          addrGungu={addrGungu}
          onAddrSidoChange={onAddrSidoChange}
          onAddrGunguChange={onAddrGunguChange}
          selectBorderClass={selectBorder}
          selectIconClass={selectIcon}
        />
      </div>
    </>
  );
};

export default GuinListPageFilters;
