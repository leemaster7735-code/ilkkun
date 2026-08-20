import React from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  DEFAULT_MENU_TITLE_BAR_ACCENT,
  MENU_SUBTITLE_BAR_FRAME,
  MENU_SUBTITLE_BAR_OUTER_PAD,
  MENU_TITLE_BAR_ROW,
  MENU_TITLE_LEAD_CELL,
  MENU_TITLE_PANEL_CONTAINER_BG,
  menuTitleDetailCellClass,
  menuTitleDetailTextClass,
  type MenuTitleBarAccent,
} from '../../mobile/common/menuTitleBarChrome';

export type CommunityTitleBarShellProps = {
  children: React.ReactNode;
  className?: string;
};

export function CommunityTitleBarShell({
  children,
  className = '',
  frameClassName = MENU_SUBTITLE_BAR_FRAME,
}: CommunityTitleBarShellProps & { frameClassName?: string }) {
  return (
    <div className={`${MENU_SUBTITLE_BAR_OUTER_PAD} ${className}`}>
      <div
        className={`relative box-border w-full min-w-0 overflow-hidden ${MENU_TITLE_PANEL_CONTAINER_BG} ${frameClassName}`}
      >
        <div className={MENU_TITLE_BAR_ROW}>{children}</div>
      </div>
    </div>
  );
}

export type CommunitySingleTitleBarProps = {
  title: string;
  className?: string;
  icon?: LucideIcon;
  accent?: MenuTitleBarAccent;
};

const CommunitySingleTitleBar: React.FC<CommunitySingleTitleBarProps> = ({
  title,
  className = '',
  icon: Icon,
  accent = DEFAULT_MENU_TITLE_BAR_ACCENT,
}) => {
  const label = String(title || '').trim();
  if (!label) return null;
  const leadIcon = accent.leadIcon || DEFAULT_MENU_TITLE_BAR_ACCENT.leadIcon;

  return (
    <CommunityTitleBarShell className={className}>
      {Icon ? (
        <div className={MENU_TITLE_LEAD_CELL} aria-hidden>
          <Icon size={17} strokeWidth={2.75} className={`shrink-0 ${leadIcon}`} />
        </div>
      ) : null}
      <div className={menuTitleDetailCellClass(accent)}>
        <h2 className={menuTitleDetailTextClass(accent)} title={label}>
          {label}
        </h2>
      </div>
    </CommunityTitleBarShell>
  );
};

export default CommunitySingleTitleBar;
