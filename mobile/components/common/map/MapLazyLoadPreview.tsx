import React from 'react';
import { Map, MapPin, Navigation } from 'lucide-react';

export type MapLazyLoadPreviewProps = {
  height?: string;
  className?: string;
  embedded?: boolean;
  departureLine?: string;
  destinationLine?: string;
  distanceLabel?: string | null;
  routeCount?: number;
  onExpand: () => void;
};

/**
 * 동적 Naver Maps JS 로드 전 정적 프리뷰 — API·발열 절감.
 * 좌표가 DB에 있으면 거리만 표시하고, 「지도 보기」 클릭 시에만 SDK 지도를 붙인다.
 */
export default function MapLazyLoadPreview({
  height = '350px',
  className = '',
  embedded = true,
  departureLine,
  destinationLine,
  distanceLabel,
  routeCount,
  onExpand,
}: MapLazyLoadPreviewProps) {
  const shellRound = embedded ? 'rounded-lg' : 'rounded-[0.95rem]';
  const hStyle = height === '100%' ? { minHeight: '280px', height: '100%' } : { height, minHeight: height };

  return (
    <div
      className={`relative w-full shrink-0 overflow-hidden bg-[#0c1018] ${shellRound} border border-white/[0.08] ${className}`.trim()}
      style={hStyle}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-900/20 via-[#0c1018] to-[#0a0e14]" aria-hidden />

      <div className="relative z-[1] flex h-full min-h-[inherit] flex-col items-center justify-center gap-3 px-4 py-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-950/40 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <Map size={20} className="text-amber-300/90" strokeWidth={2.2} />
        </div>

        {routeCount != null && routeCount > 1 ? (
          <p className="text-[10px] font-bold tracking-wide text-cyan-200/80">
            진행 경로 {routeCount}건
          </p>
        ) : null}

        {departureLine ? (
          <div className="flex max-w-full items-start justify-center gap-1.5 text-[10px] leading-snug text-white/55">
            <MapPin size={12} className="mt-0.5 shrink-0 text-emerald-400/85" />
            <span className="min-w-0 truncate">{departureLine}</span>
          </div>
        ) : null}

        {departureLine && destinationLine ? (
          <div className="h-5 w-px bg-gradient-to-b from-emerald-400/40 via-amber-400/35 to-rose-400/40" aria-hidden />
        ) : null}

        {destinationLine ? (
          <div className="flex max-w-full items-start justify-center gap-1.5 text-[10px] leading-snug text-white/55">
            <Navigation size={12} className="mt-0.5 shrink-0 text-rose-400/85" />
            <span className="min-w-0 truncate">{destinationLine}</span>
          </div>
        ) : null}

        {distanceLabel ? (
          <p className="text-[11px] font-semibold tabular-nums text-amber-100/90">{distanceLabel}</p>
        ) : null}

        <button
          type="button"
          onClick={onExpand}
          className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-5 py-2.5 text-[12px] font-black tracking-wide text-amber-50 shadow-[0_6px_20px_rgba(245,158,11,0.18)] transition active:scale-[0.98] hover:bg-amber-500/22"
        >
          <Map size={14} className="text-amber-200" />
          지도 보기
        </button>

        <p className="max-w-[240px] text-[9px] leading-relaxed text-white/30">
          버튼을 누를 때만 지도를 불러옵니다.
        </p>
      </div>
    </div>
  );
}
