import React, { useEffect, useRef, useState } from 'react';
import {
  errandAiWarmupRemainSec,
  readErrandAiSession,
} from '../../../../services/errand/errandAiAutoDispatchSession';
import { unlockErrandAiProposalAudioForGesture } from '../../../../services/ui/playRegistrationSound';

export type ErrandAiAutoDispatchToggleProps = {
  enabled: boolean;
  enableBusy?: boolean;
  adminDisabled?: boolean;
  onEnable: () => void;
  onDisable: () => void;
};

const TOGGLE_GUARD_MS = 350;

/**
 * ON 직후 10초 워밍업: 라벨만 카운트(레이아웃·레이다 구조 고정 → 깜빡임 방지).
 * 배차 수신 시 전용 상세는 ErrandAiProposalOverlay.
 */
export default function ErrandAiAutoDispatchToggle({
  enabled,
  enableBusy = false,
  adminDisabled = false,
  onEnable,
  onDisable,
}: ErrandAiAutoDispatchToggleProps) {
  const [warmupSec, setWarmupSec] = useState(0);
  const lastActionAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setWarmupSec(0);
      return;
    }
    const tick = () => {
      const left = errandAiWarmupRemainSec(readErrandAiSession());
      setWarmupSec(left);
      return left;
    };
    const left0 = tick();
    if (left0 <= 0) return;

    let cancelled = false;
    let timer: number | null = null;
    const arm = () => {
      if (cancelled) return;
      const left = tick();
      if (left <= 0) return;
      timer = window.setTimeout(arm, 1_000);
    };
    timer = window.setTimeout(arm, 1_000);
    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [enabled]);

  const guardClick = (fn: () => void) => {
    const now = Date.now();
    if (now - lastActionAtRef.current < TOGGLE_GUARD_MS) return;
    lastActionAtRef.current = now;
    fn();
  };

  const live = enabled && !adminDisabled;
  const warming = live && warmupSec > 0;
  /** ON 후 10초 — 초당 1칸. 워밍업이 끝나면 10칸 모두 점등 */
  const litCells = !live ? 0 : warming ? Math.max(0, 10 - warmupSec) : 10;
  const cellsFull = live && litCells >= 10;

  let label = '자동배차대기중';
  if (adminDisabled) label = '관리자가 AI 자동배차를 중지했습니다';
  else if (live) label = '자동배차진행중';

  return (
    <div className="box-border w-full max-w-none shrink-0 pb-1 pt-0">
      <div
        className={`errand-ai-toggle-shell relative flex h-[2.875rem] w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border px-2 ${
          live ? 'border-sky-400/50 bg-[#051525]' : 'border-white/20 bg-[#0a0f16]'
        }`}
        data-errand-ai-toggle={live ? 'on' : 'off'}
        data-errand-ai-warmup={warming ? '1' : '0'}
      >
        <div
          className={`errand-ai-label-box relative z-[1] flex h-[2.35rem] min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-lg border px-3 ${
            live ? 'bg-black/48' : 'bg-transparent'
          }`}
          data-live={live ? '1' : '0'}
        >
          <span
            className="pointer-events-none absolute inset-0 z-0 grid grid-cols-10 divide-x divide-transparent"
            aria-hidden
          >
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className={`h-full min-w-0 ${live && i < litCells ? 'bg-yellow-300/75' : 'bg-transparent'}`}
              />
            ))}
          </span>
          <span
            className={`errand-ai-digital-label relative z-10 truncate text-center text-[12px] font-semibold leading-none tracking-wide ${
              adminDisabled
                ? 'text-amber-100'
                : cellsFull
                  ? ''
                  : live
                    ? 'text-yellow-300'
                    : 'text-white'
            }`}
            style={cellsFull ? { color: '#1A2530', textShadow: 'none' } : undefined}
          >
            {label}
          </span>
        </div>

        <button
          type="button"
          disabled={enabled || enableBusy || adminDisabled}
          onPointerDown={() => unlockErrandAiProposalAudioForGesture()}
          onClick={() => {
            if (enabled || enableBusy || adminDisabled) return;
            guardClick(() => void onEnable());
          }}
          className={`relative z-[1] h-7 min-w-[2.85rem] rounded-md px-1.5 text-[10px] font-black leading-none disabled:opacity-80 ${
            live
              ? 'bg-gradient-to-b from-cyan-300 to-cyan-500 text-slate-950'
              : 'border border-white/15 bg-white/10 text-white'
          }`}
        >
          ON
        </button>
        <button
          type="button"
          onClick={() => guardClick(onDisable)}
          className={`relative z-[1] h-7 min-w-[2.85rem] rounded-md px-1.5 text-[10px] font-black leading-none ${
            !enabled && !enableBusy
              ? 'bg-white text-slate-900'
              : 'border border-white/15 bg-white/10 text-white'
          }`}
        >
          OFF
        </button>
      </div>
    </div>
  );
}
