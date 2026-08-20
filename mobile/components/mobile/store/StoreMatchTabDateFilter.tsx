/** 부동산 진행 탭 날짜 필터 — 공용 ProgressMatchTabDateFilter 래핑 */
import React, { memo } from 'react';
import ProgressMatchTabDateFilter from '../common/ProgressMatchTabDateFilter';
import { getPageAccentClasses } from '../../../utils/pageTheme';
import { STORE_TRANSFER_MATCH_TAB_PAGE_TITLE } from '../../../services/storeTransfer/storeTransferMatchHelpers';

export type StoreMatchTabDateFilterProps = {
  startDate: string;
  endDate: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
  onSearch: () => void;
};

const StoreMatchTabDateFilter: React.FC<StoreMatchTabDateFilterProps> = (props) => {
  const pageAccent = getPageAccentClasses(STORE_TRANSFER_MATCH_TAB_PAGE_TITLE);
  return <ProgressMatchTabDateFilter {...props} pageAccent={pageAccent} />;
};

export default memo(StoreMatchTabDateFilter);
