import React from 'react';
import { MOBILE_LISTING_DETAIL_FOOTER_DOCK_CLASS } from './mobileListingCardShell';

/** 모바일 전역 상세 — 하단 고정 액션바 (safe-area·블러·그라데이션 통일) */
export function MobileListingDetailFooterDock({
  children,
  notice,
  className = '',
}: {
  children: React.ReactNode;
  notice?: React.ReactNode;
  /** 화면별 safe-area 등 보강용(전역 inset 클래스는 바꾸지 않음) */
  className?: string;
}) {
  return (
    <div className={`${MOBILE_LISTING_DETAIL_FOOTER_DOCK_CLASS}${className ? ` ${className}` : ''}`}>
      {notice ? <div className="mb-0.5 w-full text-center">{notice}</div> : null}
      <div className="w-full min-w-0 max-w-full">{children}</div>
    </div>
  );
}
