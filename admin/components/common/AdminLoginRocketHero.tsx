/**
 * PC 관리자 로켓 — `@ilkkun/rocket-brand` (CSS 전용 · Tailwind 스캔 불필요)
 */
import React from 'react';
import {
  IlkkunRocketSidebarLogo,
  IlkkunRocketAdminLoginHero,
  IlkkunRocketFlowRingMarkup,
} from '@ilkkun/rocket-brand';

export function AdminSidebarRocketLogo({ className = '' }: { className?: string }) {
  return <IlkkunRocketSidebarLogo className={className} />;
}

export default function AdminLoginRocketHero({ className = '' }: { className?: string }) {
  return <IlkkunRocketAdminLoginHero className={className} />;
}

export { IlkkunRocketFlowRingMarkup, IlkkunRocketAdminLoginHero };
