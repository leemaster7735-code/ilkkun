import React, { useMemo, useState } from 'react';
import { fromISODate, toISODate } from '../utils/subPageDateUtils';

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export type MobileIsoCalendarOverlayProps = {
  open: boolean;
  value: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
  /** YYYY-MM-DD — 이보다 이른 날은 선택 불가 */
  minDate?: string;
};

const MobileIsoCalendarOverlay: React.FC<MobileIsoCalendarOverlayProps> = ({
  open,
  value,
  onSelect,
  onClose,
  minDate,
}) => {
  const [month, setMonth] = useState(() => (value ? fromISODate(value) : new Date()));

  const calendarYear = month.getFullYear();
  const calendarMonthIndex = month.getMonth();
  const daysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const firstWeekday = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const todayIso = toISODate(new Date());
  const minIso = String(minDate || '').trim();

  const selectedValue = useMemo(() => String(value || '').trim(), [value]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-[340px] max-w-[94vw] rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-slate-900 to-slate-950 p-4 shadow-[0_20px_60px_rgba(6,182,212,0.18)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="날짜 선택"
      >
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))}
            className="h-9 w-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10"
            aria-label="이전 달"
          >
            ‹
          </button>
          <div className="text-sm font-semibold tracking-wide text-white">
            {calendarYear}년 {calendarMonthIndex + 1}월
          </div>
          <button
            type="button"
            onClick={() => setMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))}
            className="h-9 w-9 rounded-full bg-white/5 text-white/80 hover:bg-white/10"
            aria-label="다음 달"
          >
            ›
          </button>
        </div>

        <div className="mb-2 grid grid-cols-7 text-center text-[10px] text-white/60">
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} className={d === '일' ? 'text-red-300/80' : d === '토' ? 'text-blue-300/80' : ''}>
              {d}
            </div>
          ))}
        </div>

        <div className="grid h-[264px] grid-cols-7 gap-1 text-center">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`empty-${i}`} className="h-8" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const iso = toISODate(new Date(calendarYear, calendarMonthIndex, day));
            const selected = iso === selectedValue;
            const today = iso === todayIso;
            const disabled = minIso ? iso < minIso : false;
            return (
              <button
                key={iso}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (disabled) return;
                  onSelect(iso);
                  onClose();
                }}
                className={`h-8 rounded-lg text-[11px] font-semibold transition-colors ${
                  disabled
                    ? 'cursor-not-allowed text-white/20'
                    : selected
                      ? 'bg-cyan-500 text-white shadow-[0_0_10px_rgba(6,182,212,0.45)]'
                      : today
                        ? 'border border-cyan-400/50 text-cyan-200 hover:bg-white/10'
                        : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MobileIsoCalendarOverlay;
