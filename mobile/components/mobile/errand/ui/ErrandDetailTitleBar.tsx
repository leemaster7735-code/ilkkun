import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../common/MenuTitleBar';
import { ERRAND_MENU_TITLE_BAR_ACCENT } from '../theme/errandPageTheme';

export default function ErrandDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={ERRAND_MENU_TITLE_BAR_ACCENT} />;
}
