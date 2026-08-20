import React from 'react';
import {
  MOBILE_LISTING_CARD_BORDER_DEFAULT,
  resolveMobileListingCardBorderClass,
  STORE_LISTING_CARD_BODY,
  STORE_LISTING_CARD_SHELL,
} from './mobileListingCardShell';

export type StoreListingCardShellProps = {
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  onClick?: () => void;
  /** 부동산 진행 1건 이상 — 테두리만 노란색 강조 */
  highlightProgress?: boolean;
};

/** 부동산·점포임대 — 목록·상세 공통 컨테이너박스 */
export function StoreListingCardShell({
  children,
  className = '',
  bodyClassName = '',
  onClick,
  highlightProgress = false,
}: StoreListingCardShellProps) {
  const borderClass = highlightProgress
    ? resolveMobileListingCardBorderClass({ highlightProgress: true })
    : MOBILE_LISTING_CARD_BORDER_DEFAULT;

  return (
    <div
      className={`${STORE_LISTING_CARD_SHELL} w-full min-w-0 max-w-full ${borderClass} ${className}`.trim()}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className={`${STORE_LISTING_CARD_BODY} ${bodyClassName}`.trim()}>{children}</div>
    </div>
  );
}

export default StoreListingCardShell;
