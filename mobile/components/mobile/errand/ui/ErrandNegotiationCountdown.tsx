import React, { memo } from 'react';
import { Timer } from 'lucide-react';
import DomCountdownText from '../../common/DomCountdownText';

type ErrandNegotiationCountdownProps = {
  deadlineMs: number;
  onExpire?: () => void;
};

/** 심부름 MH — 협상 마감까지 남은 시간 (숫자만 1초 갱신) */
const ErrandNegotiationCountdown = memo(function ErrandNegotiationCountdown({
  deadlineMs,
  onExpire,
}: ErrandNegotiationCountdownProps) {
  const enabled = Number.isFinite(deadlineMs) && deadlineMs > 0;

  return (
    <div className="absolute inset-0 z-[1] flex h-full w-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-rose-500/45 bg-rose-950/90 px-2.5 py-2 text-center shadow-[0_0_12px_rgba(244,63,94,0.12)]">
      <p className="w-full border-b border-rose-400/40 pb-1 text-center text-[9px] font-black tracking-wide text-rose-100/95">
        매칭 남은 시간
      </p>
      <div className="mt-1.5 flex w-full items-center justify-center gap-1">
        <Timer size={12} className="text-rose-200" />
        {enabled ? (
          <DomCountdownText
            endMs={deadlineMs}
            onExpire={onExpire}
            skipStaleExpire={false}
            className="font-mono text-[12px] font-bold tabular-nums text-rose-50"
          />
        ) : (
          <span className="font-mono text-[12px] font-bold tabular-nums text-rose-50">00:00</span>
        )}
      </div>
    </div>
  );
});

ErrandNegotiationCountdown.displayName = 'ErrandNegotiationCountdown';

export default ErrandNegotiationCountdown;
