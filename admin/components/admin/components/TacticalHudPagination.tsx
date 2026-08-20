import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TACTICAL_HUD_LIST_PAGE_SIZE } from '../constants/tacticalHudListSettings';

export type TacticalHudPaginationAccent = 'cyan' | 'emerald' | 'violet';

export interface TacticalHudPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  onPrev: () => void;
  onNext: () => void;
  accent: TacticalHudPaginationAccent;
  /** 기본 TACTICAL_HUD_LIST_PAGE_SIZE */
  pageSize?: number;
}

const accentBtn: Record<TacticalHudPaginationAccent, string> = {
  cyan: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100 hover:border-cyan-400/50 hover:bg-cyan-500/20 disabled:hover:bg-cyan-500/10',
  emerald:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-100 hover:border-emerald-400/50 hover:bg-emerald-500/20 disabled:hover:bg-emerald-500/10',
  violet:
    'border-violet-500/30 bg-violet-500/10 text-violet-100 hover:border-violet-400/50 hover:bg-violet-500/20 disabled:hover:bg-violet-500/10',
};

const accentText: Record<TacticalHudPaginationAccent, string> = {
  cyan: 'text-cyan-200/85',
  emerald: 'text-emerald-200/85',
  violet: 'text-violet-200/85',
};

const TacticalHudPagination: React.FC<TacticalHudPaginationProps> = ({
  page,
  totalPages,
  totalItems,
  onPrev,
  onNext,
  accent,
  pageSize = TACTICAL_HUD_LIST_PAGE_SIZE,
}) => {
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-2">
      <p className={`min-w-0 text-[10px] font-semibold tabular-nums sm:text-[11px] ${accentText[accent]}`}>
        {totalItems === 0 ? (
          '0건'
        ) : (
          <>
            <span className="text-white/50">{start}–{end}</span>
            <span className="text-white/35"> · </span>
            전체 {totalItems}건
            <span className="text-white/35"> · </span>
            <span className="text-white/45">{pageSize}건/페이지</span>
            {totalPages > 1 ? (
              <>
                <span className="text-white/35"> · </span>
                <span className="font-bold text-white/80">
                  {safePage} / {totalPages}
                </span>
              </>
            ) : null}
          </>
        )}
      </p>
      {totalPages > 1 ? (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={safePage <= 1}
            className={`inline-flex items-center gap-0.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-35 sm:text-[11px] ${accentBtn[accent]}`}
          >
            <ChevronLeft size={14} strokeWidth={2.5} />
            이전
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={safePage >= totalPages}
            className={`inline-flex items-center gap-0.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-35 sm:text-[11px] ${accentBtn[accent]}`}
          >
            다음
            <ChevronRight size={14} strokeWidth={2.5} />
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default TacticalHudPagination;
