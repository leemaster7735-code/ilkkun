import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../mobile/common/MenuTitleBar';
import { DAILY_MENU_TITLE_BAR_ACCENT } from '../theme/dailyPageTheme';

export default function DailyDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={DAILY_MENU_TITLE_BAR_ACCENT} />;
}
