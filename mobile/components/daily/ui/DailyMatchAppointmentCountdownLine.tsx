import React from 'react';
import { CalendarClock } from 'lucide-react';
import DomCountdownText from '../../mobile/common/DomCountdownText';
import {
  formatDailyAppointmentCountdown,
  formatMatchAppointmentDisplay,
  readMatchAppointmentAt,
} from '../../../services/daily/dailyMatchAppointment';
import {
  isRecruitMatchFullyComplete,
  isRecruitMatchOwnerScheduled,
} from '../../../services/daily/dailyMatchProgressStatus';

export type DailyMatchAppointmentCountdownLineProps = {
  matchRow: Record<string, unknown> | null | undefined;
  compact?: boolean;
};

const DailyMatchAppointmentCountdownLine: React.FC<DailyMatchAppointmentCountdownLineProps> = ({
  matchRow,
}) => {
  const complete = isRecruitMatchFullyComplete(matchRow);
  const scheduled = isRecruitMatchOwnerScheduled(matchRow);
  const appointmentMs = readMatchAppointmentAt(matchRow);
  const show = appointmentMs > 0 && (complete || scheduled);

  if (!show) return null;

  const dateLabel = formatMatchAppointmentDisplay(matchRow);

  return (
    <div className="mb-2 w-full min-w-0 rounded-lg border border-cyan-500/35 bg-gradient-to-r from-slate-950/95 via-slate-900/85 to-slate-950/95 px-2.5 py-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 items-start gap-1.5">
          <CalendarClock size={13} className="mt-0.5 shrink-0 text-cyan-300/90" aria-hidden />
          <span className="min-w-0 break-words text-[11px] font-bold leading-snug text-cyan-50/95">
            {dateLabel || '면접·출근일자'}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-bold text-white/50">남은시간</span>
          <DomCountdownText
            endMs={appointmentMs}
            format={formatDailyAppointmentCountdown}
            className="font-mono text-[12px] font-black tabular-nums text-amber-200"
          />
        </div>
      </div>
    </div>
  );
};

export default DailyMatchAppointmentCountdownLine;
