import React from 'react';
import { MenuDetailTitleBar, type MenuDetailTitleBarProps } from '../../common/MenuTitleBar';
import { STORE_MENU_TITLE_BAR_ACCENT } from '../theme/storePageTheme';

/** 부동산 상세·매칭 모달 전용 제목바 */
export default function StoreDetailTitleBar(props: Omit<MenuDetailTitleBarProps, 'accent'>) {
  return <MenuDetailTitleBar {...props} accent={STORE_MENU_TITLE_BAR_ACCENT} />;
}
