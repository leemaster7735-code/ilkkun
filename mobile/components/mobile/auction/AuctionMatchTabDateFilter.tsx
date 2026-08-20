/** 상품경매 진행 탭 날짜 필터 — 공용 ProgressMatchTabDateFilter 래핑 */
import React, { memo } from 'react';
import ProgressMatchTabDateFilter from '../common/ProgressMatchTabDateFilter';
import { getPageAccentClasses } from '../../../utils/pageTheme';
import { AUCTION_MATCH_TAB_PAGE_TITLE } from '../../../services/auction/auctionMatchHelpers';

export type AuctionMatchTabDateFilterProps = {
  startDate: string;
  endDate: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
  onSearch: () => void;
};

const AuctionMatchTabDateFilter: React.FC<AuctionMatchTabDateFilterProps> = (props) => {
  const pageAccent = getPageAccentClasses(AUCTION_MATCH_TAB_PAGE_TITLE);
  return <ProgressMatchTabDateFilter {...props} pageAccent={pageAccent} />;
};

export default memo(AuctionMatchTabDateFilter);
