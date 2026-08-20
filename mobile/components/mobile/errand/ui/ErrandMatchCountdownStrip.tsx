import React from 'react';
import { Clock } from 'lucide-react';
import DomCountdownText from '../../common/DomCountdownText';
import { serverNow } from '../../../../services/time/serverClock';
import {
  isErrandMatchFullyComplete,
  resolveErrandMatchProgressStep,
} from '../../../../services/errand/errandMatchProgressStatus';

export type ErrandMatchCountdownStripProps = {
  matchRow: Record<string, unknown> | null | undefined;
  compact?: boolean;
  onExpire?: () => void;
};

/** 협상 마감 epoch(ms). 초 단위 값이 오면 ms 로 정규화 */
export function resolveErrandNegotiationDeadlineMs(
  row: Record<string, unknown> | null | undefined,
): number {
  if (!row) return 0;
  const raw = Number((row as { errandDeadlineAt?: number }).errandDeadlineAt || 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw > 1_000_000_000_000 ? Math.round(raw) : Math.round(raw * 1000);
}

function countdownActiveForErrand(row: Record<string, unknown>): boolean {
  if (isErrandMatchFullyComplete(row)) return false;
  const st = resolveErrandMatchProgressStep(row);
  return st !== '매칭완료' && st !== '매칭실패';
}

export default function ErrandMatchCountdownStrip({
  matchRow,
  compact = false,
  onExpire,
}: ErrandMatchCountdownStripProps) {
  const expMsRaw = Number((matchRow as { uiDeadlineAt?: number })?.uiDeadlineAt || 0);
  const expMs =
    Number.isFinite(expMsRaw) && expMsRaw > 0
      ? expMsRaw
      : resolveErrandNegotiationDeadlineMs(matchRow);
  const show = !!matchRow && expMs > 0 && countdownActiveForErrand(matchRow);

  if (!show) return null;

  const digits = (
    <DomCountdownText
      endMs={expMs}
      onExpire={onExpire}
      skipStaleExpire={false}
      className={
        compact
          ? 'font-mono text-[11px] font-black tabular-nums leading-none'
          : 'font-mono text-[36px] font-black tabular-nums leading-none tracking-wide'
      }
    />
  );

  if (compact) {
    return (
      <div
        className="mt-1 w-full rounded-xl border border-amber-500/40 bg-slate-950/80 px-1.5 py-1 text-center text-amber-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center gap-1">
          <Clock size={10} className="opacity-80" />
          {digits}
        </div>
      </div>
    );
  }

  return null;
}

/** 탭 스윕용 — 진행 MH 가 협상 마감 지났는지 */
export function isErrandNegotiationDeadlineExpired(
  row: Record<string, unknown> | null | undefined,
  nowMs: number = serverNow(),
): boolean {
  const expMs = resolveErrandNegotiationDeadlineMs(row);
  if (!expMs) return false;
  if (!row || isErrandMatchFullyComplete(row)) return false;
  if (!countdownActiveForErrand(row)) return false;
  return nowMs >= expMs;
}
