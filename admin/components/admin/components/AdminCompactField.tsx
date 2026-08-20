import React from 'react';
import { bannerAdminFieldStyle } from '../utils/bannerAdminFieldSizing';

export type AdminCompactTheme = 'dark' | 'light';

export function adminCompactLabelClass(theme: AdminCompactTheme): string {
  return theme === 'light'
    ? 'mb-0.5 block whitespace-nowrap text-[11px] font-bold leading-none text-neutral-800'
    : 'mb-0.5 block whitespace-nowrap text-[11px] font-bold leading-none text-white/90';
}

/** 컨테이너 박스 안쪽 입력 — 테두리는 바깥 .banner-admin-field__control */
export function adminCompactInputClass(theme: AdminCompactTheme): string {
  const base =
    'box-border w-full min-w-0 max-w-full truncate rounded-md border-0 bg-transparent px-1 py-1 text-sm font-semibold outline-none transition-colors';
  return theme === 'light'
    ? `${base} text-neutral-900 placeholder:text-neutral-400 focus:ring-0`
    : `${base} text-white placeholder:text-white/40 focus:ring-0`;
}

export function adminCompactSelectClass(theme: AdminCompactTheme): string {
  const base =
    'box-border w-full min-w-0 max-w-full truncate cursor-pointer appearance-none rounded-md border-0 bg-transparent px-1 py-1 text-sm font-semibold outline-none';
  return theme === 'light'
    ? `${base} text-neutral-900 focus:ring-0`
    : `${base} text-white focus:ring-0`;
}

export type AdminCompactGridSpan = 1 | 2 | 3 | 4 | 5 | 6;
export type AdminCompactControlVariant = 'default' | 'period' | 'cost' | 'order';

type AdminCompactFieldProps = {
  label: React.ReactNode;
  theme?: AdminCompactTheme;
  contentChars?: number;
  fullWidth?: boolean;
  gridSpan?: AdminCompactGridSpan;
  blockFullWidth?: boolean;
  /** 컨테이너 박스 스타일 — period=광고기간(황금 테두리) */
  controlVariant?: AdminCompactControlVariant;
  className?: string;
  children: React.ReactNode;
};

/** 라벨 + maxLength 기준 `ch` 폭 + 동일 높이 컨테이너 박스 */
export function AdminCompactField({
  label,
  theme = 'dark',
  contentChars,
  fullWidth = false,
  gridSpan,
  blockFullWidth = false,
  controlVariant = 'default',
  className = '',
  children,
}: AdminCompactFieldProps) {
  const wrapStyle = blockFullWidth
    ? { width: '100%', minWidth: 0, maxWidth: '100%' }
    : contentChars != null
      ? bannerAdminFieldStyle(contentChars)
      : fullWidth || gridSpan != null
        ? { width: '100%', minWidth: 0, maxWidth: '100%' }
        : bannerAdminFieldStyle(12);

  const spanCls = blockFullWidth
    ? 'banner-admin-field--full w-full'
    : gridSpan != null
      ? `banner-admin-field--span-${gridSpan} w-full`
      : 'banner-admin-field--sized';

  const controlCls =
    controlVariant === 'period'
      ? 'banner-admin-field__control banner-admin-field__control--period'
      : controlVariant === 'cost'
        ? 'banner-admin-field__control banner-admin-field__control--cost'
        : controlVariant === 'order'
          ? 'banner-admin-field__control banner-admin-field__control--order'
          : 'banner-admin-field__control';

  return (
    <div
      className={`banner-admin-field inline-flex min-w-0 flex-col ${spanCls} ${className}`.trim()}
      style={wrapStyle}
    >
      <label className={adminCompactLabelClass(theme)}>{label}</label>
      <div className={controlCls}>{children}</div>
    </div>
  );
}
