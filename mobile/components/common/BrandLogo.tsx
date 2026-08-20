
import React from 'react';

interface BrandLogoProps {
  /**
   * login: 큰 히어로(관리자 로그인 로켓 아래와 동일 톤)
   * header / sidebar / mark: 소형 워드마크
   * pcAdmin: 앱 상단바 — PC 관리자 로그인「일꾼」와 동일 Gugi·그라데이션·글로우, 크기만 축소
   * lightTopBar: 밝은 배경(채팅 페이지) — 진한 워드마크
   */
  variant?: 'login' | 'header' | 'sidebar' | 'mark' | 'pcAdmin' | 'lightTopBar';
  className?: string;
}

/** PC 관리자 `AdminLoginRocketHero` 「일꾼 플랫폼」과 동일 톤 */
const PC_ADMIN_GUGI_GRADIENT = 'from-cyan-200 via-sky-300 to-violet-300';
const PC_ADMIN_GUGI_SHADOW = 'drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]';

/** 밝은 배경(채팅 페이지 등) — 진한 워드마크 */
const LIGHT_TOPBAR_GUGI_GRADIENT = 'from-cyan-700 via-sky-700 to-violet-700';
const LIGHT_TOPBAR_GUGI_SHADOW = 'drop-shadow-none';

const BrandLogo: React.FC<BrandLogoProps> = ({ variant: _variant = 'login', className = '' }) => {
  const isLightTopBar = _variant === 'lightTopBar';
  const gradient = isLightTopBar ? LIGHT_TOPBAR_GUGI_GRADIENT : PC_ADMIN_GUGI_GRADIENT;
  const shadow = isLightTopBar ? LIGHT_TOPBAR_GUGI_SHADOW : PC_ADMIN_GUGI_SHADOW;

  return (
    <div className={`flex items-center justify-center select-none ${className}`} aria-label="일꾼 로고">
      <h1
        data-ilkkun-brand-wordmark
        className={`ilkkun-brand-gugi leading-none text-transparent bg-clip-text bg-gradient-to-r ${gradient} ${shadow}`}
        style={{ paddingBottom: '0.1em' }}
      >
        일꾼
      </h1>
    </div>
  );
};

export default BrandLogo;
