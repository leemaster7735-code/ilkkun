/**
 * 심부름 목록 상단 필터 — 시/도 · 시/군/구 (구인 목록과 동일 패턴)
 */
import React from 'react';
import { MOBILE_LIST_PAGE_FILTER_INNER } from '../../common/mobileListingCardShell';
import ListPageAddressFilterRow from '../../common/ListPageAddressFilterRow';
import { ERRAND_PAGE_ACCENT } from '../theme/errandPageTheme';

export type ErrandListPageFiltersProps = {
  addrSido: string;
  addrGungu: string;
  onAddrSidoChange: (sido: string) => void;
  onAddrGunguChange: (gungu: string) => void;
};

const ErrandListPageFilters: React.FC<ErrandListPageFiltersProps> = ({
  addrSido,
  addrGungu,
  onAddrSidoChange,
  onAddrGunguChange,
}) => {
  const selectBorder = ERRAND_PAGE_ACCENT.selectBorder || 'border-amber-500/15 focus:border-amber-400';
  const selectIcon = ERRAND_PAGE_ACCENT.icon || 'text-amber-300';

  return (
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
  );
};

export default ErrandListPageFilters;
