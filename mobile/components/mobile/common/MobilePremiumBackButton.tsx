import React from 'react';
import { ChevronLeft } from 'lucide-react';

export type MobilePremiumBackButtonProps = {
  onClick: () => void;
  /** 캡션 — 기본 "뒤로" */
  label?: string;
  ariaLabel?: string;
  className?: string;
  /** 상세·탭 헤더 등 좁은 영역용 */
  compact?: boolean;
  /** 구인상세 등 — 금속·글로우 강조 */
  deluxe?: boolean;
  /** 흰 배경·황금 테두리·사각형 (구인상세 제목바) */
  lightSquare?: boolean;
};

/** 모바일 공통 — 다크·골드 캡슐 뒤로가기 (앱·웹 동일) */
const MobilePremiumBackButton: React.FC<MobilePremiumBackButtonProps> = ({
  onClick,
  label = '뒤로',
  ariaLabel,
  className = '',
  compact = false,
  deluxe = false,
  lightSquare = false,
}) => {
  if (lightSquare) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || label}
        className={`group flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-yellow-400 bg-slate-900 transition-all duration-200 hover:border-yellow-300 active:scale-[0.96] ${className}`}
      >
        <ChevronLeft
          size={18}
          strokeWidth={2.75}
          className="text-yellow-400 transition-transform duration-200 group-hover:-translate-x-0.5 group-active:-translate-x-1"
        />
      </button>
    );
  }

  return (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel || label}
    className={`group relative flex shrink-0 items-center overflow-hidden rounded-full transition-all duration-200 active:scale-[0.96] ${
      deluxe
        ? 'border border-[#e8c872]/55 bg-gradient-to-br from-[#4a3528] via-[#261a14] to-[#1a100c] shadow-[0_0_14px_rgba(212,175,55,0.22),0_4px_14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.16)] hover:border-[#f5d78e]/75 hover:shadow-[0_0_18px_rgba(212,175,55,0.35),0_6px_18px_rgba(0,0,0,0.5)]'
        : 'border border-[#b89557]/70 bg-gradient-to-br from-[#453028] via-[#2f2119] to-[#241815] shadow-[0_4px_16px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-sm hover:border-[#d4af63]/80 hover:shadow-[0_6px_20px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.18)]'
    } ${compact ? 'h-8 gap-1 pl-0.5 pr-2' : 'h-10 gap-1.5 pl-1 pr-3.5'} ${className}`}
  >
    {deluxe ? (
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-[#f5d78e]/45 to-transparent"
      />
    ) : null}
    <span
      className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-200 group-hover:opacity-100"
      style={{
        background: deluxe
          ? 'radial-gradient(circle at 30% 30%, rgba(245,215,142,0.2), transparent 55%)'
          : 'radial-gradient(circle at 28% 35%, rgba(212,175,55,0.16), transparent 58%)',
      }}
      aria-hidden
    />
    <span
      className={`relative flex shrink-0 items-center justify-center rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
        deluxe
          ? 'bg-gradient-to-br from-[#7a563f] via-[#4a3228] to-[#2e1f18] ring-2 ring-[#e8c872]/40'
          : 'bg-gradient-to-br from-[#6b4a38] to-[#3d2a22] ring-1 ring-[#c9a227]/45'
      } ${compact ? 'h-6 w-6' : 'h-7 w-7'}`}
    >
      <ChevronLeft
        size={compact ? 15 : 17}
        strokeWidth={deluxe ? 3 : 2.75}
        className={`transition-transform duration-200 group-hover:-translate-x-0.5 group-active:-translate-x-1 ${
          deluxe ? 'text-[#fff8e7] drop-shadow-[0_0_6px_rgba(245,215,142,0.55)]' : 'text-white'
        }`}
      />
    </span>
    {!compact && label ? (
      <span
        className={`relative font-bold tracking-[0.04em] ${
          deluxe ? 'text-[11px] text-[#fff8e7]' : 'text-[11px] text-white/95'
        }`}
      >
        {label}
      </span>
    ) : null}
  </button>
  );
};

export default MobilePremiumBackButton;
