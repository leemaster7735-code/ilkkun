import React from 'react';
import { AppView } from '../../../types';
import MobileAppTopBar from './MobileAppTopBar';
import { MenuDetailTitleBar } from './MenuTitleBar';
import { DEFAULT_MENU_TITLE_BAR_ACCENT } from './menuTitleBarChrome';
import { MOBILE_MENU_TOPBAR_PROPS } from '../constants/mobileTopBarLayout';

export type MobileSystemMenuPageHeaderProps = {
  title: string;
  displayLoginName: string;
  setCurrentView: (view: AppView) => void;
  onOpenMenu: () => void;
  onBack?: () => void;
  backAriaLabel?: string;
};

/**
 * 햄버거 시스템 메뉴 하위 페이지 — 구인 상세와 동일 상단바(로고) + 제목바(뒤로·제목).
 */
export function MobileSystemMenuPageHeader({
  title,
  displayLoginName,
  setCurrentView,
  onOpenMenu,
  onBack,
  backAriaLabel = '홈으로',
}: MobileSystemMenuPageHeaderProps) {
  const handleBack = onBack ?? (() => setCurrentView(AppView.MOBILE_DASHBOARD));

  return (
    <div className="shrink-0 w-full max-w-none">
      <MobileAppTopBar
        pageTitle={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={onOpenMenu}
        stickyHeader={false}
        {...MOBILE_MENU_TOPBAR_PROPS}
      />
      <MenuDetailTitleBar
        title={title}
        onBack={handleBack}
        backAriaLabel={backAriaLabel}
        accent={DEFAULT_MENU_TITLE_BAR_ACCENT}
      />
    </div>
  );
}

export default MobileSystemMenuPageHeader;
