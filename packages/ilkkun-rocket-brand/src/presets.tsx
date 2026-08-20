import React from 'react';
import { IlkkunRocketFlowRingMarkup } from './IlkkunRocketFlowRing';

/** PC 관리자 — 사이드바 「일꾼」 글자 바로 옆 */
export function IlkkunRocketSidebarLogo({ className = '' }: { className?: string }) {
  return (
    <div className="ilkkun-rocket-logo__sidebar-wrap">
      <IlkkunRocketFlowRingMarkup size="admin-sidebar" className={className} />
    </div>
  );
}

/** PC 관리자 — 로그인 상단 */
export function IlkkunRocketAdminLoginHero({ className = '' }: { className?: string }) {
  return (
    <header
      className={`ilkkun-rocket-logo__hero-wrap mb-6 ${className}`.trim()}
    >
      <div className="ilkkun-rocket-logo__hero-slot ilkkun-rocket-logo__hero-slot--admin-login">
        <IlkkunRocketFlowRingMarkup size="admin-login" />
      </div>
      <div
        className="ilkkun-rocket-logo__hero-line ilkkun-rocket-logo__hero-line--admin"
        aria-hidden
      />
    </header>
  );
}

/** 모바일·웹 — 로그인·역할선택 */
export function IlkkunRocketMobileLoginHero({ className = '' }: { className?: string }) {
  return (
    <header className={`ilkkun-rocket-logo__hero-wrap ${className}`.trim()}>
      <div className="ilkkun-rocket-logo__hero-slot ilkkun-rocket-logo__hero-slot--mobile">
        <IlkkunRocketFlowRingMarkup
          size="mobile-hero"
          className="ilkkun-rocket-logo--ring-static-top"
        />
      </div>
      <div
        className="ilkkun-rocket-logo__hero-line ilkkun-rocket-logo__hero-line--mobile"
        aria-hidden
      />
    </header>
  );
}

/** 모바일 — 상단바 (선명 · 44×44) */
export function IlkkunRocketTopBarLogo({
  className = '',
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  return (
    <IlkkunRocketFlowRingMarkup size="mobile-topbar" className={className} onClick={onClick} />
  );
}

/** 모바일 — 스플래시 */
export function IlkkunRocketSplashLogo({ className = '' }: { className?: string }) {
  return (
    <IlkkunRocketFlowRingMarkup
      size="mobile-hero"
      className={`ilkkun-rocket-logo--ring-static-top ${className}`.trim()}
    />
  );
}
