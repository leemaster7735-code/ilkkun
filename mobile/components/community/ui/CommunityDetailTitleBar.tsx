import React from 'react';
import { ChevronLeft } from 'lucide-react';
import {
  DEFAULT_MENU_TITLE_BAR_ACCENT,
  MENU_TITLE_BACK_CELL,
  menuTitleDetailCellClass,
  menuTitleDetailTextClass,
  type MenuTitleBarAccent,
} from '../../mobile/common/menuTitleBarChrome';
import { CommunityTitleBarShell } from './CommunitySingleTitleBar';

export type CommunityDetailTitleBarProps = {
  title: string;
  onBack: () => void;
  backAriaLabel?: string;
  className?: string;
  accent?: MenuTitleBarAccent;
};

const CommunityDetailTitleBar: React.FC<CommunityDetailTitleBarProps> = ({
  title,
  onBack,
  backAriaLabel = '닫기',
  className = '',
  accent = DEFAULT_MENU_TITLE_BAR_ACCENT,
}) => {
  const label = String(title || '').trim();
  if (!label) return null;
  const leadIcon = accent.leadIcon || DEFAULT_MENU_TITLE_BAR_ACCENT.leadIcon;

  return (
    <CommunityTitleBarShell className={`z-10 ${className}`}>
      <button
        type="button"
        onClick={onBack}
        aria-label={backAriaLabel}
        className={`group ${MENU_TITLE_BACK_CELL} transition-colors duration-200 hover:border-white/50 active:scale-[0.97]`}
      >
        <ChevronLeft
          size={17}
          strokeWidth={2.75}
          className={`${leadIcon} transition-transform duration-200 group-hover:-translate-x-0.5 group-active:-translate-x-1`}
          aria-hidden
        />
      </button>
      <div className={menuTitleDetailCellClass(accent)}>
        <h2 className={menuTitleDetailTextClass(accent)} title={label}>
          {label}
        </h2>
      </div>
    </CommunityTitleBarShell>
  );
};

export default CommunityDetailTitleBar;
