import React from 'react';
import RoadArrow from '../../common/RoadArrow';

export type ErrandMatchStatusBarProps = {
  /** 진행 중 매칭 신청 건수 — 0이면 대기중, 1건 이상이면 매칭중 */
  inProgressCount: number;
  className?: string;
};

/**
 * 구인 카드 「구인중 / 매칭중」 바와 동일 패턴.
 * 심부름: 진행건 0 → 대기중(시안·굵게), 1건 이상 → 매칭중(앰버·굵게).
 * 화살표는 애니 없이 전부 점등(불 켠 상태).
 */
export default function ErrandMatchStatusBar({
  inProgressCount,
  className = '',
}: ErrandMatchStatusBarProps) {
  const isMatching = inProgressCount >= 1;
  const label = isMatching ? '매칭중' : '대기중';
  const statusPillClass = isMatching
    ? 'text-white border-2 border-amber-300/80 bg-amber-600/90'
    : 'text-cyan-100 border-2 border-cyan-400 bg-cyan-950/70';
  const statusTextClass = isMatching
    ? 'listing-status-text-matching'
    : 'listing-status-text-waiting';

  return (
    <div
      className={`relative grid h-8 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center overflow-hidden rounded-lg border border-white/5 bg-black/40 px-1.5 shadow-inner ${className}`.trim()}
    >
      <div className="min-w-0 w-full justify-self-stretch overflow-hidden pr-0.5">
        <RoadArrow
          active
          color={isMatching ? 'amber' : 'cyan'}
          direction="right"
          variant={isMatching ? 'match' : 'default'}
          stretch
        />
      </div>
      <div className="z-10 flex shrink-0 flex-col items-center justify-center px-1">
        <span
          className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[9px] font-black tracking-wide ${statusPillClass}`}
        >
          <span className={statusTextClass}>{label}</span>
        </span>
      </div>
      <div className="min-w-0 w-full justify-self-stretch overflow-hidden pl-0.5">
        {isMatching ? (
          <RoadArrow active color="amber" direction="left" variant="match" stretch />
        ) : (
          <div className="h-full min-h-[1.25rem] w-full" aria-hidden />
        )}
      </div>
    </div>
  );
}
