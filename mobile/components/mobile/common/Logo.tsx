/**
 * 모바일 로고 — PC 관리자와 동일 `@ilkkun/rocket-brand` (사이즈만 축소)
 */
import React from 'react';
import { Rocket } from 'lucide-react';
import {
  IlkkunRocketFlowRingMarkup,
  IlkkunRocketTopBarLogo,
} from '@ilkkun/rocket-brand';

interface LogoProps {
  size?: 'sm' | 'lg';
  onClick?: () => void;
  className?: string;
  variant?: 'dark' | 'light' | 'emblem' | 'login';
}

const Logo: React.FC<LogoProps> = ({ size = 'lg', onClick, className = '', variant = 'dark' }) => {
  if (variant === 'login') {
    if (size === 'sm') {
      return <IlkkunRocketTopBarLogo className={className} onClick={onClick} />;
    }
    return (
      <IlkkunRocketFlowRingMarkup size="mobile-hero" className={className} onClick={onClick} />
    );
  }

  if (variant === 'emblem') {
    const isLg = size === 'lg';
    const box = isLg ? 'h-[4.5rem] w-[4.5rem] rounded-2xl' : 'h-10 w-10 rounded-xl';
    const ic = isLg ? 30 : 20;
    return (
      <div
        className={`relative flex ${box} shrink-0 cursor-pointer select-none items-center justify-center border-2 border-slate-200/90 bg-white shadow-[0_14px_36px_-20px_rgba(8,145,178,0.45),inset_0_1px_0_rgba(255,255,255,1)] ${className}`}
        onClick={onClick}
      >
        <Rocket
          size={ic}
          strokeWidth={2.25}
          className="text-cyan-600"
          style={{ transform: 'rotate(-42deg)' }}
          aria-hidden
        />
      </div>
    );
  }

  const isLg = size === 'lg';
  const containerSize = isLg ? 'w-48 h-48' : 'w-10 h-10';
  const iconSize = isLg ? 64 : 22;
  const isLight = variant === 'light';
  const ringBorder = isLight ? 'border-cyan-600/25' : 'border-cyan-500/20';
  const ringDashed = isLight ? 'border-dashed border-cyan-600/30' : 'border-dashed border-cyan-500/30';
  const innerRing = isLight
    ? 'border border-slate-200/90 bg-slate-50/80'
    : 'border border-white/5 bg-white/[0.02]';
  const scanGradient = isLight
    ? 'from-transparent via-cyan-600/12 to-transparent'
    : 'from-transparent via-cyan-400/30 to-transparent';
  const scanShadow = isLight ? 'shadow-[0_0_12px_rgba(8,145,178,0.2)]' : 'shadow-[0_0_15px_rgba(34,211,238,0.4)]';
  const coreGlow = isLight ? 'bg-cyan-500/8' : 'bg-cyan-400/10';
  const rocketClass = isLight
    ? 'text-cyan-700 fill-cyan-500/10 stroke-[1.75]'
    : 'text-white drop-shadow-[0_0_10px_rgba(34,211,238,0.8)] fill-white/10';

  return (
    <div
      className={`relative ${containerSize} flex cursor-pointer select-none items-center justify-center group ${className}`}
      onClick={onClick}
    >
      <div className={`absolute inset-0 rounded-full border ${ringBorder}`} />
      <div className={`absolute inset-2 rounded-full ${ringDashed}`} />
      <div className={`absolute inset-[15%] rounded-full ${innerRing}`} />

      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div
          className={`absolute left-0 top-0 h-[20%] w-full bg-gradient-to-b ${scanGradient} animate-[scan-vertical_2.5s_ease-in-out_infinite] ${scanShadow}`}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center">
        <div className={`absolute inset-0 rounded-full blur-xl ${coreGlow}`} />

        <div className="relative">
          <Rocket
            size={iconSize}
            strokeWidth={1.5}
            className={rocketClass}
            style={{ transform: 'rotate(-45deg)' }}
          />
        </div>
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes scan-vertical {
          0% { top: -20%; opacity: 0; }
          20% { opacity: 1; }
          80% { opacity: 1; }
          100% { top: 120%; opacity: 0; }
        }
      `,
        }}
      />
    </div>
  );
};

export default Logo;
