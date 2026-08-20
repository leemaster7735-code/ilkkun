import React, { memo, useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import type { PageAccent } from '../../utils/pageTheme/pageThemeTypes';
import MobileIsoCalendarOverlay from '../mobile/common/MobileIsoCalendarOverlay';

function formatDateLabel(iso: string): string {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[1]}.${m[2]}.${m[3]}`;
}

export type GuinMatchTabDateFilterProps = {
  startDate: string;
  endDate: string;
  onStartDateChange: (iso: string) => void;
  onEndDateChange: (iso: string) => void;
  onSearch: () => void;
  pageAccent: PageAccent;
};

const GuinMatchTabDateFilter: React.FC<GuinMatchTabDateFilterProps> = ({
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
      <div className="mt-0 w-full min-w-0 max-w-none space-y-2 bg-slate-950 py-1">
        <div className="flex w-full min-w-0 max-w-none items-stretch gap-2">
          <button
            type="button"
            onClick={() => setCalendarField('start')}
            className={`relative flex h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="min-w-0 break-words text-[11px] font-bold text-white">
              {formatDateLabel(startDate) || '시작일 선택'}
            </span>
          </button>
          <span className="flex shrink-0 items-center text-xs font-medium text-white/40">~</span>
          <button
            type="button"
            onClick={() => setCalendarField('end')}
            className={`relative flex h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl border bg-slate-800/50 px-3 text-left ${pageAccent.borderSoft}`}
          >
            <Calendar size={16} className={`shrink-0 ${pageAccent.icon}`} />
            <span className="min-w-0 break-words text-[11px] font-bold text-white">
              {formatDateLabel(endDate) || '종료일 선택'}
            </span>
          </button>
          <button
            type="button"
            onClick={onSearch}
            className={`flex h-11 min-w-[4.5rem] shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-[11px] font-bold text-white shadow-lg transition-all ${pageAccent.actionBtn}`}
          >
            <Search size={12} /> 검색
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

export default memo(GuinMatchTabDateFilter);
