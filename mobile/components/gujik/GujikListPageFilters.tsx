/**
 * 구직 목록 상단 필터 — 구직 전용 상태·스타일.
 */
import React from 'react';
import { GUJIK_PAGE_ACCENT } from '../../utils/pageTheme/gujikPageTheme';
import GujikCategoryFilter from './GujikCategoryFilter';
import { MOBILE_LIST_PAGE_FILTER_INNER } from '../mobile/common/mobileListingCardShell';
import ListPageAddressFilterRow from '../mobile/common/ListPageAddressFilterRow';

export type GujikListPageFiltersProps = {
  selectedCategory: string;
  onSelectCategory: (label: string) => void;
  addrSido: string;
  addrGungu: string;
  onAddrSidoChange: (sido: string) => void;
  onAddrGunguChange: (gungu: string) => void;
};

const GujikListPageFilters: React.FC<GujikListPageFiltersProps> = ({
  selectedCategory,
  onSelectCategory,
  addrSido,
  addrGungu,
  onAddrSidoChange,
  onAddrGunguChange,
}) => {
  const selectBorder = GUJIK_PAGE_ACCENT.selectBorder;
  const selectIcon = GUJIK_PAGE_ACCENT.icon;

  return (
    <>
      <div className="px-3">
        <GujikCategoryFilter selectedCategory={selectedCategory} onSelectCategory={onSelectCategory} />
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

export default GujikListPageFilters;
