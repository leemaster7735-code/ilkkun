import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import MobileIsoCalendarOverlay from '../../mobile/common/MobileIsoCalendarOverlay';
import { weekdayLabelFromYmd } from '../../../services/daily/dailyMatchAppointment';
import { showAppAlert } from '../../../services/ui/appAlertStore';

export type DailyInterviewScheduleValue = {
  matchAppointmentDate: string;
  matchAppointmentWeekday: string;
  matchAppointmentAmPm: string;
  matchAppointmentTime: string;
};

export type DailyInterviewScheduleModalProps = {
  open: boolean;
  title?: string;
  /** 등록자가 입력한 값 — 신청자 확인 모드 */
  readOnly?: boolean;
  initial?: Partial<DailyInterviewScheduleValue>;
  pending?: boolean;
  onClose: () => void;
  onConfirm: (value: DailyInterviewScheduleValue) => void;
};

const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTE_OPTIONS = ['00', '10', '20', '30', '40', '50'] as const;

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateKorean(iso: string): string {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[1]}.${m[2]}.${m[3]}`;
}

function normalizeMinute(raw: string): string {
  const n = Number(String(raw || '').replace(/\D/g, ''));
  if (!Number.isFinite(n)) return '00';
  const rounded = Math.min(50, Math.round(n / 10) * 10);
  return String(rounded).padStart(2, '0');
}

function parseInitialTime(
  initial: Partial<DailyInterviewScheduleValue> | undefined,
): { hour: string; minute: string; amPm: string } {
  const timeHm = String(initial?.matchAppointmentTime || '09:00').trim();
  const tm = timeHm.match(/^(\d{1,2}):(\d{2})/);
  const minute = normalizeMinute(tm?.[2] || '00');
  if (!tm) {
    return {
      hour: '09',
      minute: '00',
      amPm: String(initial?.matchAppointmentAmPm || '오전').trim() || '오전',
    };
  }
  const h24 = Number(tm[1]);
  if (h24 >= 12) {
    const h12 = h24 === 12 ? 12 : h24 - 12;
    return {
      hour: String(h12).padStart(2, '0'),
      minute,
      amPm: String(initial?.matchAppointmentAmPm || '오후').trim() || '오후',
    };
  }
  const h12 = h24 === 0 ? 12 : h24;
  return {
    hour: String(h12).padStart(2, '0'),
    minute,
    amPm: String(initial?.matchAppointmentAmPm || '오전').trim() || '오전',
  };
}

function h12SlotMinutes(hour: string, minute: string, amPm: string): number {
  let h = Number(hour);
  if (!Number.isFinite(h)) h = 9;
  const m = Number(minute);
  if (amPm === '오후' && h < 12) h += 12;
  if (amPm === '오전' && h === 12) h = 0;
  return h * 60 + (Number.isFinite(m) ? m : 0);
}

/** 오늘 선택 시 — 현재 시각 이후 다음 10분 슬롯(분 단위) */
function minSelectableMinutesToday(now = new Date()): number {
  const total = now.getHours() * 60 + now.getMinutes() + 1;
  return Math.min(24 * 60 - 1, Math.ceil(total / 10) * 10);
}

function isFutureScheduleSlot(
  dateYmd: string,
  amPm: string,
  hour: string,
  minute: string,
  now = new Date(),
): boolean {
  const today = todayYmd();
  if (dateYmd < today) return false;
  if (dateYmd > today) return true;
  return h12SlotMinutes(hour, minute, amPm) >= minSelectableMinutesToday(now);
}

function findNextFutureScheduleSlot(
  dateYmd: string,
  now = new Date(),
): { dateYmd: string; amPm: string; hour: string; minute: string } {
  let d = dateYmd < todayYmd() ? todayYmd() : dateYmd;
  for (const ap of ['오전', '오후'] as const) {
    for (const h of HOUR_OPTIONS) {
      for (const m of MINUTE_OPTIONS) {
        if (isFutureScheduleSlot(d, ap, h, m, now)) {
          return { dateYmd: d, amPm: ap, hour: h, minute: m };
        }
      }
    }
  }
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const y = tomorrow.getFullYear();
  const mo = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const day = String(tomorrow.getDate()).padStart(2, '0');
  return { dateYmd: `${y}-${mo}-${day}`, amPm: '오전', hour: '09', minute: '00' };
}

function clampScheduleToFuture(
  dateYmd: string,
  amPm: string,
  hour: string,
  minute: string,
  now = new Date(),
): { dateYmd: string; amPm: string; hour: string; minute: string } {
  if (isFutureScheduleSlot(dateYmd, amPm, hour, minute, now)) {
    return { dateYmd: dateYmd < todayYmd() ? todayYmd() : dateYmd, amPm, hour, minute };
  }
  return findNextFutureScheduleSlot(dateYmd, now);
}

const DailyInterviewScheduleModal: React.FC<DailyInterviewScheduleModalProps> = ({
  open,
  title = '면접·출근일자',
  readOnly = false,
  initial,
  pending = false,
  onClose,
  onConfirm,
}) => {
  const [dateYmd, setDateYmd] = useState(() => String(initial?.matchAppointmentDate || todayYmd()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [amPm, setAmPm] = useState(() => parseInitialTime(initial).amPm);
  const [hour, setHour] = useState(() => parseInitialTime(initial).hour);
  const [minute, setMinute] = useState(() => parseInitialTime(initial).minute);

  useEffect(() => {
    if (!open) return;
    const parsed = parseInitialTime(initial);
    if (readOnly) {
      setDateYmd(String(initial?.matchAppointmentDate || todayYmd()));
      setAmPm(parsed.amPm);
      setHour(parsed.hour);
      setMinute(parsed.minute);
      setCalendarOpen(false);
      return;
    }
    const rawDate = String(initial?.matchAppointmentDate || todayYmd());
    const clamped = clampScheduleToFuture(rawDate, parsed.amPm, parsed.hour, parsed.minute);
    setDateYmd(clamped.dateYmd);
    setAmPm(clamped.amPm);
    setHour(clamped.hour);
    setMinute(clamped.minute);
    setCalendarOpen(false);
  }, [open, initial, readOnly]);

  const today = todayYmd();
  const isToday = dateYmd === today;

  const availableHours = useMemo(() => {
    if (!isToday) return HOUR_OPTIONS;
    return HOUR_OPTIONS.filter((h) =>
      MINUTE_OPTIONS.some((m) => isFutureScheduleSlot(dateYmd, amPm, h, m)),
    );
  }, [dateYmd, amPm, isToday]);

  const availableMinutes = useMemo(() => {
    if (!isToday) return [...MINUTE_OPTIONS];
    return MINUTE_OPTIONS.filter((m) => isFutureScheduleSlot(dateYmd, amPm, hour, m));
  }, [dateYmd, amPm, hour, isToday]);

  const amPmToggleEnabled = useMemo(() => {
    if (!isToday) return { 오전: true, 오후: true };
    return {
      오전: HOUR_OPTIONS.some((h) =>
        MINUTE_OPTIONS.some((m) => isFutureScheduleSlot(dateYmd, '오전', h, m)),
      ),
      오후: HOUR_OPTIONS.some((h) =>
        MINUTE_OPTIONS.some((m) => isFutureScheduleSlot(dateYmd, '오후', h, m)),
      ),
    };
  }, [dateYmd, isToday]);

  useEffect(() => {
    if (!open || readOnly) return;
    if (!availableHours.includes(hour) && availableHours.length > 0) {
      setHour(availableHours[0]);
    }
  }, [open, readOnly, availableHours, hour]);

  useEffect(() => {
    if (!open || readOnly) return;
    if (!availableMinutes.includes(minute) && availableMinutes.length > 0) {
      setMinute(availableMinutes[0]);
    }
  }, [open, readOnly, availableMinutes, minute]);

  const scheduleIsFuture = isFutureScheduleSlot(dateYmd, amPm, hour, minute);

  const handleDateSelect = useCallback(
    (iso: string) => {
      const clamped = clampScheduleToFuture(iso, amPm, hour, minute);
      setDateYmd(clamped.dateYmd);
      setAmPm(clamped.amPm);
      setHour(clamped.hour);
      setMinute(clamped.minute);
    },
    [amPm, hour, minute],
  );

  const handleAmPmToggle = useCallback(() => {
    const next = amPm === '오전' ? '오후' : '오전';
    if (isToday && !amPmToggleEnabled[next as '오전' | '오후']) return;
    const clamped = clampScheduleToFuture(dateYmd, next, hour, minute);
    setAmPm(clamped.amPm);
    setHour(clamped.hour);
    setMinute(clamped.minute);
  }, [amPm, amPmToggleEnabled, dateYmd, hour, minute, isToday]);

  const weekday = useMemo(() => {
    const fromInitial = String(initial?.matchAppointmentWeekday || '').trim();
    if (readOnly && fromInitial) return fromInitial;
    return weekdayLabelFromYmd(dateYmd);
  }, [dateYmd, initial?.matchAppointmentWeekday, readOnly]);

  const timeLabel = useMemo(
    () => [amPm, `${hour}:${minute}`].filter(Boolean).join(' '),
    [amPm, hour, minute],
  );

  if (!open) return null;

  const handleConfirm = () => {
    if (readOnly) {
      onConfirm({
        matchAppointmentDate: dateYmd,
        matchAppointmentWeekday: weekday,
        matchAppointmentAmPm: amPm,
        matchAppointmentTime: `${hour}:${minute}`,
      });
      return;
    }
    if (!scheduleIsFuture) {
      showAppAlert('현재 시각 이전 날짜·시간은 약속으로 잡을 수 없습니다.');
      const clamped = clampScheduleToFuture(dateYmd, amPm, hour, minute);
      setDateYmd(clamped.dateYmd);
      setAmPm(clamped.amPm);
      setHour(clamped.hour);
      setMinute(clamped.minute);
      return;
    }
    onConfirm({
      matchAppointmentDate: dateYmd,
      matchAppointmentWeekday: weekday,
      matchAppointmentAmPm: amPm,
      matchAppointmentTime: `${hour}:${minute}`,
    });
  };

  return (
    <>
      <div className="absolute inset-0 z-[140] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
        <div className="w-full max-w-sm rounded-2xl border border-cyan-500/35 bg-slate-900 p-5 shadow-2xl">
          <h3 className="mb-1 text-center text-base font-bold text-white">{title}</h3>
          <p className="mb-4 text-center text-[11px] text-white/55">
            {readOnly
              ? '등록자가 입력한 면접·출근 일정입니다. 내용을 확인한 뒤 매칭확정해 주세요.'
              : '면접·출근 일정을 선택해 주세요'}
            {!readOnly ? (
              <>
                <br />
                <span className="text-white/40">지난 날짜·시간은 선택할 수 없습니다</span>
              </>
            ) : null}
          </p>

          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/70">날짜 · 요일</p>
              {readOnly ? (
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2">
                  <Calendar size={16} className="shrink-0 text-cyan-300/80" />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                    {formatDateKorean(dateYmd) || dateYmd}
                  </span>
                  <span className="shrink-0 rounded-lg bg-cyan-500/15 px-2 py-0.5 text-xs font-bold text-cyan-100">
                    {weekday ? `${weekday}요일` : '요일'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCalendarOpen(true)}
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-left active:bg-slate-900"
                >
                  <Calendar size={16} className="shrink-0 text-cyan-300/80" />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                    {formatDateKorean(dateYmd) || '날짜 선택'}
                  </span>
                  <span className="shrink-0 rounded-lg bg-cyan-500/15 px-2 py-0.5 text-xs font-bold text-cyan-100">
                    {weekday ? `${weekday}요일` : '요일'}
                  </span>
                </button>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/70">시간</p>
              {readOnly ? (
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2">
                  <Clock size={16} className="shrink-0 text-amber-300/80" />
                  <span className="text-sm font-bold text-white">{timeLabel}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950 p-2">
                  <Clock size={16} className="ml-1 shrink-0 text-amber-300/80" />
                  <button
                    type="button"
                    onClick={handleAmPmToggle}
                    disabled={isToday && !amPmToggleEnabled[amPm === '오전' ? '오후' : '오전']}
                    className="h-10 w-12 shrink-0 rounded-lg border border-white/20 bg-white/5 text-[11px] font-bold text-white active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {amPm}
                  </button>
                  <select
                    value={hour}
                    onChange={(e) => setHour(e.target.value)}
                    aria-label="시"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-1 text-center text-sm font-bold text-white outline-none"
                  >
                    {availableHours.map((h) => (
                      <option key={h} value={h} className="bg-slate-900">
                        {Number(h)}시
                      </option>
                    ))}
                  </select>
                  <select
                    value={minute}
                    onChange={(e) => setMinute(e.target.value)}
                    aria-label="분"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-1 text-center text-sm font-bold text-white outline-none"
                  >
                    {availableMinutes.map((m) => (
                      <option key={m} value={m} className="bg-slate-900">
                        {m}분
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white/90"
            >
              {readOnly ? '닫기' : '취소'}
            </button>
            {!readOnly ? (
              <button
                type="button"
                disabled={pending || !dateYmd || !hour || !minute || !scheduleIsFuture}
                onClick={handleConfirm}
                className="h-10 flex-1 rounded-xl border border-cyan-500/40 bg-cyan-500 text-xs font-bold text-white disabled:opacity-50"
              >
                확인
              </button>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={handleConfirm}
                className="h-10 flex-1 rounded-xl border border-emerald-500/40 bg-emerald-500 text-xs font-bold text-white disabled:opacity-50"
              >
                매칭확정
              </button>
            )}
          </div>
        </div>
      </div>

      {!readOnly ? (
        <MobileIsoCalendarOverlay
          open={calendarOpen}
          value={dateYmd}
          minDate={today}
          onSelect={handleDateSelect}
          onClose={() => setCalendarOpen(false)}
        />
      ) : null}
    </>
  );
};

export default DailyInterviewScheduleModal;
