import React, { memo } from 'react';
import { Handshake } from 'lucide-react';

type ErrandTileGlyphProps = {
  className?: string;
  /** 고정 박스 모드: 바깥 정사각형 한 변 길이(px) */
  size?: number;
  lite?: boolean;
  /** 등록자(원글)·기본 / 신청자(매칭 행) 톤 분리 */
  variant?: 'default' | 'poster' | 'applicant';
  /**
   * true: 부모(사진 슬롯)를 가득 채우고, 악수 아이콘만 iconSize로 고정.
   * false: size×size 박스 안에 비율에 맞춰 아이콘 배치(메뉴 타일 등).
   */
  fill?: boolean;
  /** fill 모드에서 Handshake 표시 크기(px) */
  iconSize?: number;
};

const VARIANT_STYLES: Record<
  NonNullable<ErrandTileGlyphProps['variant']>,
  { shell: string; icon: string }
> = {
  default: {
    shell:
      'border-2 border-cyan-400/50 bg-gradient-to-br from-slate-900/95 via-slate-950 to-black shadow-[0_0_28px_rgba(34,211,238,0.16),inset_0_1px_0_rgba(255,255,255,0.07)]',
    icon: 'text-cyan-200 drop-shadow-[0_0_12px_rgba(34,211,238,0.45)]',
  },
  poster: {
    shell:
      'border-2 border-amber-400/60 bg-gradient-to-br from-amber-950/90 via-slate-950 to-black shadow-[0_0_26px_rgba(245,158,11,0.32),inset_0_1px_0_rgba(255,255,255,0.06)]',
    icon: 'text-amber-200 drop-shadow-[0_0_14px_rgba(251,191,36,0.5)]',
  },
  applicant: {
    shell:
      'border-2 border-emerald-400/55 bg-gradient-to-br from-emerald-950/88 via-slate-950 to-black shadow-[0_0_26px_rgba(16,185,129,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]',
    icon: 'text-emerald-200 drop-shadow-[0_0_14px_rgba(52,211,153,0.48)]',
  },
};

/**
 * 심부름 카드·메뉴용 악수 아이콘 — 미래형 네온 톤
 */
const ErrandTileGlyph = memo(function ErrandTileGlyph({
  className = '',
  size = 40,
  lite = false,
  variant = 'default',
  fill = false,
  iconSize = 58,
}: ErrandTileGlyphProps) {
  const vs = VARIANT_STYLES[variant] || VARIANT_STYLES.default;

  const handshakePx = fill
    ? Math.max(22, Math.round(iconSize))
    : Math.max(18, Math.round(size * 0.52));

  const inner = (
    <Handshake
      size={handshakePx}
      strokeWidth={lite ? 1.85 : 2}
      className={vs.icon}
    />
  );

  if (fill) {
    return (
      <div
        className={`flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-xl ${vs.shell} ${className}`.trim()}
        aria-hidden
      >
        {inner}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center rounded-2xl ${vs.shell} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {inner}
    </div>
  );
});

ErrandTileGlyph.displayName = 'ErrandTileGlyph';

export default ErrandTileGlyph;
