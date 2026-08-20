import React from 'react';
import { HardHat, Briefcase, MapPin } from 'lucide-react';
import type { MockUser } from '../types';
import { liveMatchRowCenterStatus } from '../../../services/admin/liveMatchingRowMapping';
import LiveMatchAvatar from './LiveMatchAvatar';
import MatchTimer from './MatchTimer';
import RoadArrow from './RoadArrow';

export type LiveMatchingTacticalRowsProps = {
  variant: 'worker' | 'employer';
  rows: MockUser[];
  onSelectRow: (row: MockUser) => void;
};

function liveMatchCategoryEmploymentLabel(row: MockUser): string {
  const category = String(row.category || '').trim();
  const employmentType = String(row.employmentType || '').trim();
  if (category && employmentType && category !== employmentType) {
    return `${category} · ${employmentType}`;
  }
  return employmentType || category || '구인';
}

const LiveMatchingTacticalRows: React.FC<LiveMatchingTacticalRowsProps> = ({ variant, rows, onSelectRow }) => {
  const rowCls = variant === 'worker' ? 'tac-hud-inner-row--worker' : 'tac-hud-inner-row--employer';
  const chipCls =
    variant === 'worker'
      ? 'border-cyan-500/30 bg-cyan-500/20 text-cyan-300'
      : 'border-purple-500/30 bg-purple-500/20 text-purple-300';
  const tgtBorder = variant === 'worker' ? 'border-cyan-500/50' : 'border-purple-500/50';
  const arrowIn = variant === 'worker' ? 'cyan' : 'purple';
  const waitRing =
    variant === 'worker'
      ? 'border-dashed border-cyan-400/55 bg-black/45 text-cyan-100/95'
      : 'border-dashed border-purple-400/55 bg-black/45 text-purple-100/95';

  return (
    <>
      {rows.map((row) => {
        const center = liveMatchRowCenterStatus(row, variant);
        const inMatch = center.inMatch;
        const hasTarget = inMatch && Boolean(row.target);
        const metaLabel = liveMatchCategoryEmploymentLabel(row);
        return (
          <div
            key={row.id}
            onClick={() => onSelectRow(row)}
            className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
          >
            <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
              <LiveMatchAvatar src={row.image} alt={row.name} />
              <div className="min-w-0 flex-1">
                <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{row.name}</h4>
                <div className="mt-1 flex flex-nowrap items-center gap-x-2 overflow-hidden">
                  <span
                    className={`admin-live-match-employment-type max-w-[min(100%,10rem)] shrink-0 truncate whitespace-nowrap rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}
                    title={metaLabel}
                  >
                    {metaLabel}
                  </span>
                  <span className="flex min-w-0 max-w-[min(100%,8rem)] items-center gap-1 truncate text-[9px] text-white/50">
                    <MapPin size={9} /> {row.loc}
                  </span>
                </div>
              </div>
            </div>
            <div className="admin-live-match-row-center flex h-full w-max max-w-none flex-col items-center justify-center justify-self-center gap-2 overflow-visible py-1">
              <div className="flex w-max max-w-none shrink-0 justify-center overflow-visible px-0.5">
                {row.date ? (
                  <MatchTimer
                    layout="liveRowDetailed"
                    dateStr={row.date}
                    expiresAtIso={inMatch ? row.matchWindowExpiresAt : null}
                    showCountdown={inMatch}
                  />
                ) : (
                  <span className="text-[10px] font-bold tracking-tight text-white/35">접수 시각 없음</span>
                )}
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 items-center px-0.5">
                <div className="grid w-full min-h-0 min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-x-2">
                  <div className="flex min-h-0 min-w-0 items-center justify-end overflow-hidden" aria-hidden>
                    <RoadArrow
                      active
                      color={arrowIn}
                      direction="right"
                      variant="default"
                      chevronCount={3}
                      iconSize={15}
                    />
                  </div>
                  <div className="flex justify-center text-center">
                    <span
                      className={`inline-flex text-[10px] font-bold whitespace-nowrap shadow-md ${
                        inMatch
                          ? 'rounded-full border border-emerald-400 bg-emerald-600 px-3 py-1 text-white'
                          : `rounded-full border px-3 py-1 tracking-wide ${waitRing}`
                      }`}
                    >
                      {center.label}
                    </span>
                  </div>
                  <div className="flex min-h-0 min-w-0 items-center justify-start overflow-hidden" aria-hidden>
                    {inMatch ? (
                      <RoadArrow active color="cyan" direction="left" variant="match" chevronCount={3} iconSize={15} />
                    ) : (
                      <span className="pointer-events-none block min-h-[1.25rem] w-full min-w-[4.5rem] max-w-[7.5rem] select-none opacity-0" />
                    )}
                  </div>
                </div>
              </div>
            </div>
            {hasTarget ? (
              <div className="flex min-h-0 min-w-0 items-center justify-end justify-self-stretch">
                <div className="flex w-full max-w-full items-center justify-end gap-3 animate-[slideInRight_0.3s_ease-out]">
                  <div className="min-w-0 text-right">
                    <h4 className="truncate text-sm font-bold text-white">{row.target!.name}</h4>
                    <div className="mt-1 flex items-center justify-end gap-2">
                      <span className="flex max-w-[100px] items-center gap-1 truncate text-[9px] text-white/50">
                        {row.target!.loc} <MapPin size={9} />
                      </span>
                    </div>
                  </div>
                  <LiveMatchAvatar
                    src={row.target!.image}
                    alt={row.target!.name || ''}
                    frameClassName={tgtBorder}
                  />
                </div>
              </div>
            ) : (
              <div className="min-h-0 min-w-0 justify-self-stretch bg-transparent" aria-hidden />
            )}
          </div>
        );
      })}
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-white/35">
          {variant === 'worker' ? (
            <HardHat className="h-10 w-10 opacity-40" strokeWidth={1.5} />
          ) : (
            <Briefcase className="h-10 w-10 opacity-40" strokeWidth={1.5} />
          )}
          <span className="text-xs font-bold">표시할 회원이 없습니다.</span>
        </div>
      ) : null}
    </>
  );
};

export default LiveMatchingTacticalRows;
