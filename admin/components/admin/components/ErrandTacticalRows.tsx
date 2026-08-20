import React from 'react';
import { HandHelping, MapPin, Navigation } from 'lucide-react';
import RoadArrow from './RoadArrow';
import { formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import {
  applicantNameFromMh,
  errandApplyCountFromOrigin,
  errandCompletionTimestampMs,
  errandListingHasMatchingInProgress,
  errandOfferDigits,
  errandOutcomeLabel,
  errandPosterName,
  errandRouteShort,
  errandTitleLine,
  firstErrandApplicant,
  formatErrandNegotiationRemain,
  formatWonFromDigits,
  isErrandMhNegotiating,
} from '../../../utils/errandAdmin';
import { isErrandCategoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

export type ErrandTacticalRowsProps = {
  variant: 'live' | 'completed';
  /** 심부름 원글 행만 */
  rows: Record<string, unknown>[];
  nowMs: number;
  onSelectRow: (row: Record<string, unknown>) => void;
  mhByOrigin: Map<string, Record<string, unknown>[]>;
};

const ErrandTacticalRows: React.FC<ErrandTacticalRowsProps> = ({
  variant,
  rows,
  nowMs,
  onSelectRow,
  mhByOrigin,
}) => {
  const rowCls = variant === 'live' ? 'tac-hud-inner-row--worker' : 'tac-hud-inner-row--employer';
  const chipCls =
    variant === 'live'
      ? 'border-amber-500/30 bg-amber-500/15 text-amber-200'
      : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200';
  const tgtBorder = variant === 'live' ? 'border-amber-400/45' : 'border-emerald-400/45';

  return (
    <>
      {rows.map((row) => {
        const id = String(row.id ?? '');
        const route = errandRouteShort(row);
        const title = errandTitleLine(row);
        const poster = errandPosterName(row);
        const cat = isErrandCategoryRow(row)
          ? ERRAND_CATEGORY_CANONICAL
          : String(row.category ?? '').trim() || ERRAND_CATEGORY_CANONICAL;
        const mhList = id ? mhByOrigin.get(id) : undefined;
        const first = firstErrandApplicant(mhList);
        const firstName = first ? applicantNameFromMh(first) : '';
        const applyN = errandApplyCountFromOrigin(row);
        const rest = Math.max(0, applyN - 1);
        const offerFirst = first ? errandOfferDigits(first) : '';
        const statusOrigin = String(row.status || '').trim() || '—';
        const hasMatchingProgress = errandListingHasMatchingInProgress(row, mhList);
        const hasApplicant = applyN > 0 || !!firstName;
        const bidirectionalArrows = hasApplicant || hasMatchingProgress;
        const statusShownLive = hasMatchingProgress ? '매칭중' : statusOrigin;

        if (variant === 'live') {
          const negotiating = mhList?.filter((m) => isErrandMhNegotiating(m)) ?? [];
          const nearestDl = negotiating.reduce((acc, m) => {
            const dl = Number((m as { errandDeadlineAt?: unknown }).errandDeadlineAt || 0) || 0;
            if (!dl) return acc;
            if (!acc) return dl;
            return Math.min(acc, dl);
          }, 0 as number);
          const remain = nearestDl ? formatErrandNegotiationRemain(nearestDl, nowMs) : null;

          return (
            <div
              key={id}
              onClick={() => onSelectRow(row)}
              className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
            >
              <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-amber-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
                >
                  <HandHelping className="text-amber-200/85" size={22} strokeWidth={1.75} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{poster}</h4>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{title}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`max-w-[92px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                      {cat}
                    </span>
                    <span className="flex max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                      <MapPin size={9} /> {route}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center justify-self-stretch gap-2 py-1">
                <div className="flex max-w-full flex-nowrap items-center justify-center gap-x-1 overflow-x-auto text-[10px] font-bold tabular-nums leading-tight text-amber-100/95">
                  <Navigation size={11} className="shrink-0 opacity-80" aria-hidden />
                  <span className="shrink-0 text-amber-300/95">{statusShownLive}</span>
                  {remain ? (
                    <span className="min-w-0 max-w-[min(100%,12rem)] shrink truncate font-mono text-[9px] text-amber-200/90">
                      · 협상 {remain}
                    </span>
                  ) : null}
                </div>
                <div className="flex min-h-0 min-w-0 flex-1 items-center px-0.5">
                  <div className="grid w-full min-h-0 min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-x-2">
                    <div className="flex min-h-0 min-w-0 items-center justify-end overflow-hidden" aria-hidden>
                      <RoadArrow
                        active
                        color="cyan"
                        direction="right"
                        variant={bidirectionalArrows ? 'match' : 'default'}
                        chevronCount={3}
                        iconSize={15}
                      />
                    </div>
                    <div className="flex justify-center text-center">
                      <span
                        className={`inline-flex text-[10px] font-bold whitespace-nowrap shadow-md ${
                          applyN > 0
                            ? 'rounded-full border border-amber-400/55 bg-amber-600/35 px-3 py-1 text-amber-50'
                            : 'rounded-full border border-dashed border-white/20 bg-black/45 px-3 py-1 tracking-wide text-white/70'
                        }`}
                      >
                        {applyN > 0 ? `지원 ${applyN}명` : '지원 대기'}
                      </span>
                    </div>
                    <div className="flex min-h-0 min-w-0 items-center justify-start overflow-hidden" aria-hidden>
                      {bidirectionalArrows ? (
                        <RoadArrow
                          active
                          color="cyan"
                          direction="left"
                          variant="match"
                          chevronCount={3}
                          iconSize={15}
                        />
                      ) : (
                        <span className="pointer-events-none block min-h-[1.25rem] w-full min-w-[4.5rem] max-w-[7.5rem] select-none opacity-0" />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex min-h-0 min-w-0 items-center justify-end justify-self-stretch">
                <div className="flex w-full max-w-full items-center justify-end gap-3 animate-[slideInRight_0.3s_ease-out]">
                  <div className="min-w-0 text-right">
                    <h4 className="truncate text-sm font-bold text-amber-200">
                      {firstName ? firstName : '—'}
                      {rest > 0 ? (
                        <span className="text-[11px] font-semibold text-white/45"> 외 {rest}명</span>
                      ) : null}
                    </h4>
                    <p className="mt-1 text-[10px] font-bold text-white/45">
                      {offerFirst ? formatWonFromDigits(offerFirst) : '제시금 —'}
                    </p>
                    <div className="mt-1 flex items-center justify-end gap-2">
                      <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                        선착 지원자
                      </span>
                    </div>
                  </div>
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg ${tgtBorder}`}
                  >
                    <HandHelping className="text-amber-200/75" size={22} strokeWidth={1.65} aria-hidden />
                  </div>
                </div>
              </div>
            </div>
          );
        }

        const ts = errandCompletionTimestampMs(row);
        const whenIso = ts ? new Date(ts).toISOString() : '';
        const whenLine = whenIso ? formatKoreanDetailedDateTime(whenIso) : '—';
        const label = errandOutcomeLabel(row);
        const digits = errandOfferDigits(row);
        const winner = (() => {
          const w = String(
            (row as { matchRequesterName?: unknown }).matchRequesterName ||
              (row as { matchedPartner?: { name?: string } }).matchedPartner?.name ||
              '',
          ).trim();
          if (w) return w;
          const last = mhList?.length ? mhList[mhList.length - 1] : null;
          return last ? applicantNameFromMh(last) : '—';
        })();

        return (
          <div
            key={id}
            onClick={() => onSelectRow(row)}
            className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
          >
            <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-emerald-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
              >
                <HandHelping className="text-emerald-200/85" size={22} strokeWidth={1.75} aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{poster}</h4>
                <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{title}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className={`max-w-[92px] truncate rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                    {cat}
                  </span>
                  <span className="flex max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                    <MapPin size={9} /> {route}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center justify-self-stretch gap-2 py-1">
              <div className="flex max-w-full flex-nowrap items-center justify-center gap-x-1 overflow-x-auto text-[10px] font-bold tabular-nums leading-tight text-emerald-100/95">
                <span className="shrink-0 text-emerald-300/95">완료</span>
                <span className="min-w-0 max-w-[min(100%,15rem)] shrink truncate text-emerald-100/90">{whenLine}</span>
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 items-center px-0.5">
                <div className="grid w-full min-h-0 min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-x-2">
                  <div className="flex min-h-0 min-w-0 items-center justify-end overflow-hidden" aria-hidden>
                    <RoadArrow active color="purple" direction="right" variant="default" chevronCount={3} iconSize={15} />
                  </div>
                  <div className="flex justify-center text-center">
                    <span className="inline-flex rounded-full border border-emerald-400/40 bg-emerald-700/55 px-3 py-1 text-[10px] font-bold whitespace-nowrap text-white shadow-md">
                      {label}
                    </span>
                  </div>
                  <div className="flex min-h-0 min-w-0 items-center justify-start overflow-hidden" aria-hidden>
                    <RoadArrow active color="purple" direction="left" variant="match" chevronCount={3} iconSize={15} />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex min-h-0 min-w-0 items-center justify-end justify-self-stretch">
              <div className="flex w-full max-w-full items-center justify-end gap-3">
                <div className="min-w-0 text-right">
                  <h4 className="truncate text-sm font-bold text-amber-200">{formatWonFromDigits(digits)}</h4>
                  <p className="mt-1 truncate text-[10px] font-bold text-white/50">{winner}</p>
                  <div className="mt-1 flex justify-end">
                    <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                      확정 금액 · 수행자
                    </span>
                  </div>
                </div>
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-emerald-950/90 to-slate-950 shadow-lg ${tgtBorder}`}
                >
                  <HandHelping className="text-emerald-200/80" size={22} strokeWidth={1.65} aria-hidden />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-white/35">
          <HandHelping className="h-10 w-10 opacity-40" strokeWidth={1.5} />
          <span className="text-xs font-bold">
            {variant === 'live'
              ? `진행 중인 ${ERRAND_CATEGORY_CANONICAL}이 없습니다.`
              : '표시할 완료 건이 없습니다.'}
          </span>
        </div>
      ) : null}
    </>
  );
};

export default ErrandTacticalRows;
