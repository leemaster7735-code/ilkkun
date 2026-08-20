import React from 'react';
import { MOBILE_CONTENT_HORIZONTAL_PAD } from '../constants/mobileContentLayout';
import { pickRecruitTitleBarAccent } from '../../../utils/pageTheme/resolveRecruitPageTheme';
import type { TitleBarAccent } from '../../../utils/pageTheme/pageThemeTypes';

export interface MobilePageTitleBarProps {
  /** 표시할 메뉴 제목(예: 구인, 구인상세, 매칭내역, 점포임대 상세). 비어 있으면 렌더 안 함 */
  pageTitle?: string;
  /** 작은 보조 라벨(좌측 미니 라벨) — 예: 'PAGE' / 'DETAIL' */
  pageSubtitle?: string;
  /** 우측 보조 슬롯(예: 카운터·상태) */
  trailing?: React.ReactNode;
  className?: string;
  /** 메뉴 자동 색상 대신 고정 악센트(구인 제목바와 동일 톤 등) */
  accent?: TitleBarAccent;
}

/**
 * 메뉴별 제목 컬러 매핑.
 * 메뉴/상세 변형('구인상세' 등)도 동일 색으로 묶음.
 */
function pickAccent(title: string): {
  bar: string;
  glow: string;
  ring: string;
  text: string;
  side: string;
  dot: string;
} {
  const t = String(title || '').replace(/\s/g, '');
  const has = (...keys: string[]) => keys.some((k) => t.includes(k));

  const recruit = pickRecruitTitleBarAccent(t);
  if (recruit) return recruit;

  if (has('심부름', '심부룸')) {
    return {
      bar: 'from-violet-950/85 via-slate-950 to-violet-950/85',
      glow: 'from-violet-300/0 via-violet-300/65 to-violet-300/0',
      ring: 'border-violet-400/35',
      text: 'from-violet-100 via-white to-violet-200',
      side: 'via-violet-300/40',
      dot: 'bg-violet-300',
    };
  }
  if (has('매칭내역', '매칭')) {
    return {
      bar: 'from-teal-950/85 via-slate-950 to-teal-950/85',
      glow: 'from-teal-300/0 via-teal-300/65 to-teal-300/0',
      ring: 'border-teal-400/35',
      text: 'from-teal-100 via-white to-teal-200',
      side: 'via-teal-300/40',
      dot: 'bg-teal-300',
    };
  }
  if (has('부동산', '매장양도양수', '점포임대', '상점임대', '상가임대')) {
    return {
      bar: 'from-amber-950/85 via-slate-950 to-amber-950/85',
      glow: 'from-amber-300/0 via-amber-300/70 to-amber-300/0',
      ring: 'border-amber-400/40',
      text: 'from-amber-100 via-white to-amber-200',
      side: 'via-amber-300/45',
      dot: 'bg-amber-300',
    };
  }
  if (has('폐업제품', '상품판매', '상품경매')) {
    return {
      bar: 'from-fuchsia-950/85 via-slate-950 to-fuchsia-950/85',
      glow: 'from-fuchsia-300/0 via-fuchsia-300/65 to-fuchsia-300/0',
      ring: 'border-fuchsia-400/35',
      text: 'from-fuchsia-100 via-white to-fuchsia-200',
      side: 'via-fuchsia-300/40',
      dot: 'bg-fuchsia-300',
    };
  }
  if (has('커뮤니티')) {
    return {
      bar: 'from-indigo-950/85 via-slate-950 to-indigo-950/85',
      glow: 'from-indigo-300/0 via-indigo-300/65 to-indigo-300/0',
      ring: 'border-indigo-400/35',
      text: 'from-indigo-100 via-white to-indigo-200',
      side: 'via-indigo-300/40',
      dot: 'bg-indigo-300',
    };
  }
  return {
    bar: 'from-slate-900/85 via-slate-950 to-slate-900/85',
    glow: 'from-amber-300/0 via-amber-300/55 to-amber-300/0',
    ring: 'border-white/15',
    text: 'from-slate-100 via-white to-slate-200',
    side: 'via-white/35',
    dot: 'bg-amber-300',
  };
}

/**
 * 모든 메뉴 페이지·상세 페이지 상단바 바로 아래에 들어가는 풀폭 제목바.
 * - 가로 풀사이즈, 그라데이션 + 양옆 장식 라인
 * - 제목은 정중앙 출력(긴 제목은 자동 truncate)
 * - 메뉴별 색상 자동 매핑(구인=blue, 구직=cyan, 일당=emerald 등)
 */
const MobilePageTitleBar: React.FC<MobilePageTitleBarProps> = ({
  pageTitle,
  pageSubtitle,
  trailing,
  className = '',
  accent: accentOverride,
}) => {
  const t = String(pageTitle || '').trim();
  if (!t) return null;
  const accent = accentOverride ?? pickAccent(t);
  const sub = String(pageSubtitle || '').trim();

  return (
    <div
      className={[
        'mobile-page-title-bar relative box-border w-full shrink-0',
        'bg-gradient-to-r',
        accent.bar,
        'shadow-[0_8px_24px_-18px_rgba(0,0,0,0.85)]',
        className,
      ].join(' ')}
      role="heading"
      aria-level={1}
    >
      {/** 상단 가는 글로우 라인 */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${accent.glow}`}
      />
      {/** 하단 가는 글로우 라인 */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r ${accent.glow}`}
      />
      {/** 좌·우 살짝 빛나는 코너 */}
      <span
        aria-hidden
        className="pointer-events-none absolute -left-px top-1/2 h-6 w-px -translate-y-1/2 bg-white/15"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-px top-1/2 h-6 w-px -translate-y-1/2 bg-white/15"
      />

      <div className={`relative grid h-9 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
        {/** 좌측 장식 라인 + (옵션) 부제 */}
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${accent.dot} shadow-[0_0_8px_currentColor]`} />
          <span
            aria-hidden
            className={`h-px flex-1 bg-gradient-to-r from-transparent ${accent.side} to-transparent`}
          />
          {sub ? (
            <span className="hidden min-w-0 max-w-[8rem] truncate pr-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/55 sm:inline-block">
              {sub}
            </span>
          ) : null}
        </div>

        {/** 중앙 제목 — 풀폭 가운데 */}
        <h2
          className="relative mx-auto inline-flex max-w-full items-center justify-center text-center font-black tracking-tight"
          title={t}
        >
          <span
            className={`bg-gradient-to-r bg-clip-text text-transparent drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] ${accent.text} text-[14px] sm:text-[15px] leading-none whitespace-nowrap`}
          >
            {t}
          </span>
        </h2>

        {/** 우측 장식 라인 + (옵션) trailing */}
        <div className="flex min-w-0 items-center justify-end gap-2 overflow-hidden">
          <span
            aria-hidden
            className={`h-px flex-1 bg-gradient-to-l from-transparent ${accent.side} to-transparent`}
          />
          {trailing ? (
            <div className="shrink-0 text-[10px] font-bold tracking-wide text-white/65">{trailing}</div>
          ) : null}
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${accent.dot} shadow-[0_0_8px_currentColor]`} />
        </div>
      </div>
    </div>
  );
};

export default MobilePageTitleBar;
