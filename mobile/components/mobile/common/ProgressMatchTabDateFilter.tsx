/**
 * 부동산·상품경매·점포임대·심부름 진행 탭 — 날짜 검색 UI (안내 문구 없음).
 */
import React, { memo, useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import type { PageAccent } from '../../../utils/pageTheme/pageThemeTypes';
import MobileIsoCalendarOverlay from './MobileIsoCalendarOverlay';

export type ProgressMatchTabDateFilterProps = {
  startDate: string;
  endDate: string;
  onStartDateChange: (iso: string) => void;
  onEndDateChange: (iso: string) => void;
  onSearch: () => void;
  pageAccent: PageAccent;
};

const ProgressMatchTabDateFilter: React.FC<ProgressMatchTabDateFilterProps> = ({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onSearch,
  pageAccent,
}) => {
  const [calendarField, setCalendarField] = useState<'start' | 'end' | null>(null);

  return (
    <>
      <div className="mt-0 w-full max-w-full space-y-2 bg-slate-950 px-3 py-1">
        <div className="grid w-full max-w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2">
          <button
            type="button"
            onClick={() => setCalendarField('start')}
            className={`relative flex h-11 min-w-0 w-full items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-white">
              {startDate || '시작일 선택'}
            </span>
          </button>
          <span className="shrink-0 text-xs font-medium text-white/40">~</span>
          <button
            type="button"
            onClick={() => setCalendarField('end')}
            className={`relative flex h-11 min-w-0 w-full items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-white">
              {endDate || '종료일 선택'}
            </span>
          </button>
          <button
            type="button"
            onClick={onSearch}
            className={`flex h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[10px] font-bold text-white shadow-lg transition-all ${pageAccent.actionBtn}`}
          >
            <Search size={11} /> 검색
          </button>
        </div>
      </div>

      <MobileIsoCalendarOverlay
        open={calendarField === 'start'}
        value={startDate}
        onSelect={onStartDateChange}
        onClose={() => setCalendarField(null)}
      />
      <MobileIsoCalendarOverlay
        open={calendarField === 'end'}
        value={endDate}
        onSelect={onEndDateChange}
        onClose={() => setCalendarField(null)}
      />
    </>
  );
};

export default memo(ProgressMatchTabDateFilter);
