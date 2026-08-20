import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronLeft } from 'lucide-react';
import {
  DEFAULT_MENU_TITLE_BAR_ACCENT,
  MENU_SUBTITLE_BAR_FRAME,
  MENU_SUBTITLE_BAR_OUTER_PAD,
  MENU_TITLE_BACK_CELL,
  MENU_TITLE_BAR_ROW,
  MENU_TITLE_CELL_MIN_H,
  MENU_TITLE_LEAD_CELL,
  MENU_TITLE_PANEL_CONTAINER_BG,
  MENU_TITLE_TAB_BUTTON_BASE,
  MENU_TITLE_TAB_TONE_ACTIVE,
  MENU_TITLE_TAB_TONE_INACTIVE,
  menuTitleDetailCellClass,
  menuTitleDetailTextClass,
  type MenuTitleBarAccent,
} from './menuTitleBarChrome';

export type MenuTitleBarShellProps = {
  children: React.ReactNode;
  className?: string;
};

export function MenuTitleBarShell({ children, className = '' }: MenuTitleBarShellProps) {
  return (
    <div className={`${MENU_SUBTITLE_BAR_OUTER_PAD} ${className}`}>
      <div
        className={`relative box-border w-full min-w-0 overflow-hidden ${MENU_TITLE_PANEL_CONTAINER_BG} ${MENU_SUBTITLE_BAR_FRAME}`}
      >
        <div className={MENU_TITLE_BAR_ROW}>{children}</div>
      </div>
    </div>
  );
}

function TabCountBadge({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  return (
    <span className="inline-flex min-w-[17px] shrink-0 items-center justify-center rounded-full border border-rose-300/50 bg-rose-500 px-1 text-[9px] font-black leading-4 text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export type MenuTabButtonProps = {
  active: boolean;
  label: string;
  Icon: LucideIcon;
  onClick: () => void;
  badge?: number;
  /** @deprecated 채팅 탭은 항상 표시 — `disabled` 사용 */
  visible?: boolean;
  /** true — 매칭·진행 없을 때 탭 비활성(표시만, 클릭 불가) */
  disabled?: boolean;
};

export function MenuTabButton({
  active,
  label,
  Icon,
  onClick,
  badge,
  visible = true,
  disabled = false,
}: MenuTabButtonProps) {
  if (!visible) return null;
  const tone = active ? MENU_TITLE_TAB_TONE_ACTIVE : MENU_TITLE_TAB_TONE_INACTIVE;
  const accent = DEFAULT_MENU_TITLE_BAR_ACCENT;
  return (
    <button
      type="button"
      onClick={() => {
        if (disabled) return;
        onClick();
      }}
      disabled={disabled}
      aria-pressed={active}
      aria-current={active ? 'page' : undefined}
      aria-disabled={disabled || undefined}
      className={`${MENU_TITLE_TAB_BUTTON_BASE} ${tone} ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
    >
      <Icon
        size={15}
        strokeWidth={active ? 2.5 : 2}
        className={active ? `shrink-0 ${accent.activeText}` : 'shrink-0 text-white'}
        aria-hidden
      />
      <span
        className={`ilkkun-brand-gugi inline-flex max-w-full items-center justify-center gap-0.5 truncate text-[12px] leading-none sm:text-[13px] ${
          active ? `font-bold ${accent.activeText}` : 'font-medium text-white'
        }`}
      >
        <span className="truncate">{label}</span>
        <TabCountBadge count={badge} />
      </span>
    </button>
  );
}

export type MenuSingleTitleBarProps = {
  title: string;
  className?: string;
  icon?: LucideIcon;
  accent?: MenuTitleBarAccent;
};

export function MenuSingleTitleBar({
  title,
  className = '',
  icon: Icon,
  accent = DEFAULT_MENU_TITLE_BAR_ACCENT,
}: MenuSingleTitleBarProps) {
  const label = String(title || '').trim();
  if (!label) return null;
  const leadIcon = accent.leadIcon || DEFAULT_MENU_TITLE_BAR_ACCENT.leadIcon;

  return (
    <MenuTitleBarShell className={className}>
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
    </MenuTitleBarShell>
  );
}

export type MenuDetailTitleBarProps = {
  title: string;
  onBack: () => void;
  backAriaLabel?: string;
  className?: string;
  accent?: MenuTitleBarAccent;
};

export function MenuDetailTitleBar({
  title,
  onBack,
  backAriaLabel = '닫기',
  className = '',
  accent = DEFAULT_MENU_TITLE_BAR_ACCENT,
}: MenuDetailTitleBarProps) {
  const label = String(title || '').trim();
  if (!label) return null;
  const leadIcon = accent.leadIcon || DEFAULT_MENU_TITLE_BAR_ACCENT.leadIcon;

  return (
    <MenuTitleBarShell className={`z-10 ${className}`}>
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
    </MenuTitleBarShell>
  );
}

/** @deprecated GuinStyle* 호환 — 신규는 MenuTabButton 사용 */
export const GUIN_MENU_TITLE_CELL_MIN_H = MENU_TITLE_CELL_MIN_H;
