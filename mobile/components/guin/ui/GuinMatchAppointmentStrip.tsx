import React, { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import DomCountdownText from '../../mobile/common/DomCountdownText';
import { serverNow } from '../../../services/time/serverClock';
import {
  formatMatchAppointmentDisplay,
  formatGuinAppointmentCountdown,
  GUIN_MATCH_REVIEW_WINDOW_DAYS,
  isGuinMatchReviewWindowOpen,
  readMatchAppointmentAt,
  guinMatchReviewWindowEndsAt,
} from '../../../services/guin/guinMatchAppointment';
import { isRecruitMatchFullyComplete } from '../../../services/guin/guinMatchProgressStatus';

export type GuinMatchAppointmentStripProps = {
  matchRow: Record<string, unknown> | null | undefined;
  compact?: boolean;
};

const GuinMatchAppointmentStrip: React.FC<GuinMatchAppointmentStripProps> = ({
  matchRow,
  compact = false,
}) => {
  const complete = isRecruitMatchFullyComplete(matchRow);
  const appointmentMs = readMatchAppointmentAt(matchRow);
  const show = complete && appointmentMs > 0;
  const [passed, setPassed] = useState(() => show && serverNow() >= appointmentMs);
  const reviewEnd = guinMatchReviewWindowEndsAt(matchRow);
  const reviewOpen = isGuinMatchReviewWindowOpen(matchRow, serverNow());

  if (!show) return null;

  const label = formatMatchAppointmentDisplay(matchRow);
  const shell = compact
    ? 'mt-1 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2 py-1.5 text-center'
    : 'rounded-2xl border-2 border-emerald-500/40 bg-emerald-950/30 px-4 py-4 text-center shadow-lg w-full';

  return (
    <div className={shell}>
      <div className="mb-1 flex items-center justify-center gap-1.5 text-emerald-200/90">
        <CalendarClock size={compact ? 12 : 14} />
        <span className={`font-bold ${compact ? 'text-[10px]' : 'text-[11px]'}`}>매칭확정 · 면접·출근</span>
      </div>
      <div className={`font-bold text-emerald-50 ${compact ? 'text-[11px]' : 'text-sm'}`}>{label}</div>
      {!passed ? (
        <>
          <div className={`font-bold text-amber-100/85 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
            약속까지 남은시간
          </div>
          <DomCountdownText
            endMs={appointmentMs}
            format={formatGuinAppointmentCountdown}
            onExpire={() => setPassed(true)}
            skipStaleExpire={false}
            className={`font-mono font-black tabular-nums text-amber-200 ${compact ? 'text-[13px]' : 'text-2xl'}`}
          />
        </>
      ) : reviewOpen && reviewEnd > 0 ? (
        <div className={`mt-1 text-cyan-200/90 ${compact ? 'text-[10px]' : 'text-xs'}`}>
          리뷰 작성 · {GUIN_MATCH_REVIEW_WINDOW_DAYS}일 이내 ·{' '}
          <DomCountdownText
            endMs={reviewEnd}
            format={formatGuinAppointmentCountdown}
            className="inline font-mono font-black tabular-nums"
          />{' '}
          남음
        </div>
      ) : (
        <div className={`mt-1 text-white/45 ${compact ? 'text-[10px]' : 'text-xs'}`}>약속 일시 경과</div>
      )}
    </div>
  );
};

export default GuinMatchAppointmentStrip;
