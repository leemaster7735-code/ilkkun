import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../mobile/common/MenuTitleBar';
import { ALBA_MENU_TITLE_BAR_ACCENT } from '../theme/albaPageTheme';

export default function AlbaDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={ALBA_MENU_TITLE_BAR_ACCENT} />;
}
