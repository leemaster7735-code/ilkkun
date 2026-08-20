import React, { useEffect, useState } from 'react';
import type { Banner } from '../../../types';
import { decomposeBannerPeriodToMonthsAndDays } from '../../../services/pageAds/pageAdConstants';
import type { AdminCompactTheme } from './AdminCompactField';

const MAX_MONTH_DIGITS = 3;
const MAX_DAY_DIGITS = 3;

type Props = {
  banner: Banner;
  theme: AdminCompactTheme;
  onMonthsChange?: (monthsStr: string) => void;
  onDaysChange?: (daysStr: string) => void;
};

function pad2(raw: string): string {
  const n = parseInt(String(raw ?? '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(n) || n < 0) return '00';
  return String(Math.min(n, 999)).padStart(2, '0');
}

function syncFromBanner(banner: Banner): { months: string; days: string } {
  const { months, extraDays } = decomposeBannerPeriodToMonthsAndDays(banner.startDate, banner.endDate);
  const m = months > 0 ? months : extraDays > 0 ? 0 : 1;
  return { months: pad2(String(m)), days: pad2(String(extraDays)) };
}

/** 출력개월·일 — 한 줄 `00개월00일` (부모 컨테이너 박스 안) */
export default function BannerMonthCountInput({ banner, theme, onMonthsChange, onDaysChange }: Props) {
  const isLight = theme === 'light';
  const syncKey = `${banner.id}\u001f${banner.startDate}\u001f${banner.endDate}`;
  const [monthsDraft, setMonthsDraft] = useState(() => syncFromBanner(banner).months);
  const [daysDraft, setDaysDraft] = useState(() => syncFromBanner(banner).days);
  const [monthsFocused, setMonthsFocused] = useState(false);
  const [daysFocused, setDaysFocused] = useState(false);

  useEffect(() => {
    const synced = syncFromBanner(banner);
    setMonthsDraft(synced.months);
    setDaysDraft(synced.days);
  }, [syncKey]);

  const inputClass =
    'w-[1.75rem] min-w-[1.75rem] max-w-[1.75rem] shrink-0 border-0 bg-transparent py-0 text-center text-xs font-semibold outline-none tabular-nums';
  const suffixClass = `shrink-0 text-[11px] font-bold leading-none whitespace-nowrap ${
    isLight ? 'text-neutral-700' : 'text-amber-200'
  }`;

  const monthsDisplay = monthsFocused ? monthsDraft.replace(/\D/g, '').slice(0, MAX_MONTH_DIGITS) : pad2(monthsDraft);
  const daysDisplay = daysFocused ? daysDraft.replace(/\D/g, '').slice(0, MAX_DAY_DIGITS) : pad2(daysDraft);

  const normalizeMonthsBlur = () => {
    setMonthsFocused(false);
    const padded = pad2(monthsDraft);
    setMonthsDraft(padded);
    const n = parseInt(padded, 10);
    if (n <= 0) {
      const synced = syncFromBanner(banner);
      setMonthsDraft(synced.months);
      onMonthsChange?.(String(parseInt(synced.months, 10)));
      return;
    }
    onMonthsChange?.(String(n));
  };

  const normalizeDaysBlur = () => {
    setDaysFocused(false);
    const padded = pad2(daysDraft);
    setDaysDraft(padded);
    onDaysChange?.(String(parseInt(padded, 10)));
  };

  return (
    <div className="banner-admin-month-row flex h-full w-full min-w-0 flex-nowrap items-center justify-center gap-0.5 overflow-hidden">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="00"
        maxLength={MAX_MONTH_DIGITS}
        aria-label="출력 개월"
        className={inputClass}
        value={monthsDisplay}
        onFocus={() => {
          setMonthsFocused(true);
          setMonthsDraft(monthsDisplay.replace(/^0+/, '') || '0');
        }}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, MAX_MONTH_DIGITS);
          setMonthsDraft(v);
          if (v === '') return;
          const n = parseInt(v, 10);
          if (n >= 0) onMonthsChange?.(v);
        }}
        onBlur={normalizeMonthsBlur}
      />
      <span className={suffixClass}>개월</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="00"
        maxLength={MAX_DAY_DIGITS}
        aria-label="추가 일수"
        className={inputClass}
        value={daysDisplay}
        onFocus={() => {
          setDaysFocused(true);
          setDaysDraft(daysDisplay.replace(/^0+/, '') || '0');
        }}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, MAX_DAY_DIGITS);
          setDaysDraft(v);
          onDaysChange?.(v === '' ? '0' : v);
        }}
        onBlur={normalizeDaysBlur}
      />
      <span className={suffixClass}>일</span>
    </div>
  );
}
