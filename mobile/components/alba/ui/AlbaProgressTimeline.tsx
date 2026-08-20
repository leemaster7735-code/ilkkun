/**
 * 아르바이트 매칭 진행상황 — 프리미엄 5단계 스테퍼 (기업=황금 / 개인=청록)
 */
import React from 'react';
import { Check } from 'lucide-react';
import type { RecruitProgressStep } from '../../../services/alba/albaMatchProgressStatus';

export interface RecruitProgressTimelineProps {
  currentStatus: RecruitProgressStep;
  className?: string;
  /** 매칭완료 — 5단계 모두 완료 표시 */
  allComplete?: boolean;
  /** 매칭확정 단계 — 신청자 「매칭확정」 강조 */
  pulseFinalize?: boolean;
  /** 확인중 단계 — 등록자·신청자 공통 깜박임 */
  pulseConfirming?: boolean;
  /** 최종확정 단계 — 등록자 「최종확정」 강조 */
  pulseFinalConfirm?: boolean;
  /** 진행상황 옆 기업·개인 회원 색상 범례 */
  showRoleLegend?: boolean;
}

const STAGES: ReadonlyArray<{ key: RecruitProgressStep; label: string; role: 'corp' | 'person' }> = [
  { key: '등록', label: '등록', role: 'corp' },
  { key: '신청', label: '신청', role: 'person' },
  { key: '확인중', label: '확인중', role: 'corp' },
  { key: '매칭확정', label: '매칭확정', role: 'person' },
  { key: '최종확정', label: '최종확정', role: 'corp' },
];

const CORP_COLOR = '#E8B923';
const PERSON_COLOR = '#00A3FF';

function stepAccent(role: 'corp' | 'person'): string {
  return role === 'corp' ? CORP_COLOR : PERSON_COLOR;
}

const RecruitProgressTimeline: React.FC<RecruitProgressTimelineProps> = ({
  currentStatus,
  className = '',
  allComplete = false,
  pulseFinalize = false,
  pulseConfirming = false,
  pulseFinalConfirm = false,
  showRoleLegend = false,
}) => {
  const currentIndex = Math.max(
    0,
    STAGES.findIndex((s) => s.key === currentStatus),
  );
  const lineEndIndex = allComplete
    ? STAGES.length - 1
    : Math.max(0, Math.min(currentIndex, STAGES.length - 1));
  const fillWidthPct =
    STAGES.length <= 1 || lineEndIndex <= 0
      ? 0
      : (lineEndIndex / (STAGES.length - 1)) * 76;

  return (
    <div className={`recruit-progress-premium w-full min-w-0 rounded-xl ${className}`}>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-[10px] font-black tracking-[0.14em] text-white/88">진행상황</span>
        {showRoleLegend ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[8px] font-bold text-amber-200/95">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(232,185,35,0.8)]" aria-hidden />
              기업회원
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 text-[8px] font-bold text-cyan-200/95">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,163,255,0.75)]" aria-hidden />
              개인회원
            </span>
          </div>
        ) : null}
      </div>

      <div className="relative px-0.5 pb-1 pt-0.5">
        <div
          className="pointer-events-none absolute left-[12%] right-[12%] top-[14px] h-[3px] rounded-full bg-slate-700/80"
          aria-hidden
        />
        <div
          className="recruit-progress-track-fill pointer-events-none absolute left-[12%] top-[14px] h-[3px] rounded-full"
          style={{
            width: `${fillWidthPct}%`,
            background: `linear-gradient(90deg, ${CORP_COLOR}cc, ${PERSON_COLOR}cc)`,
            transition: 'width 700ms ease-out',
            willChange: 'width',
          }}
          aria-hidden
        />

        <div className="relative grid grid-cols-5 gap-0.5">
          {STAGES.map((stage, index) => {
            const done = allComplete || index < lineEndIndex;
            const active = !allComplete && index === currentIndex;
            const pulseThis =
              active &&
              (stage.key === '최종확정'
                ? pulseFinalConfirm
                : stage.key === '매칭확정'
                  ? pulseFinalize
                  : stage.key === '확인중'
                    ? pulseConfirming
                    : true);
            const color = stepAccent(stage.role);
            const stationClass =
              stage.role === 'corp'
                ? 'recruit-progress-station-corp'
                : 'recruit-progress-station-person';

            return (
              <div key={stage.key} className="flex min-w-0 flex-col items-center gap-1">
                <div
                  className={[
                    'recruit-progress-station flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-black',
                    stationClass,
                    done ? `${stationClass} recruit-progress-station-done` : '',
                    active ? `${stationClass} recruit-progress-station-active` : '',
                    pulseThis ? 'recruit-progress-station-glow scale-110' : '',
                    !done && !active ? 'border-slate-600/80 text-slate-500' : 'text-white',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    {
                      ['--recruit-accent' as string]: color,
                      backgroundColor: active && !done ? 'rgba(15, 23, 42, 0.95)' : done ? color : undefined,
                      transition: active || done ? 'transform 300ms ease, box-shadow 300ms ease' : 'none',
                      willChange: active ? 'transform' : 'auto',
                    } as React.CSSProperties
                  }
                >
                  {done && !active ? <Check size={13} strokeWidth={3} /> : index + 1}
                </div>
                <span
                  className={[
                    'max-w-[2.75rem] truncate text-center text-[8px] font-bold leading-none',
                    active ? 'text-white' : done ? 'text-white/88' : 'text-slate-500',
                  ].join(' ')}
                >
                  {stage.label}
                </span>
                {active ? (
                  <span
                    className="recruit-progress-now-dot h-1 w-1 rounded-full"
                    style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }}
                    aria-hidden
                  />
                ) : (
                  <span className="h-1" aria-hidden />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default RecruitProgressTimeline;
