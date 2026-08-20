import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../common/MenuTitleBar';
import { AUCTION_MENU_TITLE_BAR_ACCENT } from '../theme/auctionPageTheme';

export default function AuctionDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={AUCTION_MENU_TITLE_BAR_ACCENT} />;
}
