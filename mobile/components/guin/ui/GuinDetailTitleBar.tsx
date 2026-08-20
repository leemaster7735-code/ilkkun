import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../mobile/common/MenuTitleBar';
import { GUIN_MENU_TITLE_BAR_ACCENT } from '../theme/guinPageTheme';

export default function GuinDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={GUIN_MENU_TITLE_BAR_ACCENT} />;
}
