import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../mobile/common/MenuTitleBar';
import { GUJIK_MENU_TITLE_BAR_ACCENT } from '../theme/gujikPageTheme';

export default function GujikDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={GUJIK_MENU_TITLE_BAR_ACCENT} />;
}
