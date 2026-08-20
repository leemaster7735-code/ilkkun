import React from 'react';
import { Building2, MapPin, Navigation, Zap } from 'lucide-react';
import RoadArrow from './RoadArrow';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import { formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';
import { getListingStripFields, getRegistrantSummaryLine } from '../realEstate/realEstateListingSummary';

export type RealEstateTacticalRowsProps = {
  variant: 'live' | 'completed';
  rows: RealEstateAdminListing[];
  onSelectRow: (row: RealEstateAdminListing) => void;
  onHideListing?: (row: RealEstateAdminListing) => void | Promise<void>;
};

function listingStatusLabel(row: RealEstateAdminListing, variant: 'live' | 'completed'): string {
  const raw = String(row.posting?.status || '').trim();
  if (variant === 'completed') return raw || '완료';
  if (row.posting?.isMatching) return '매칭중';
  return raw || '등록중';
}

function listingHasMatch(row: RealEstateAdminListing): boolean {
  if (row.posting?.isMatching) return true;
  const partner = String(row.posting?.matchCounterpartName || '').trim();
  return Boolean(partner);
}

const RealEstateTacticalRows: React.FC<RealEstateTacticalRowsProps> = ({
  variant,
  rows,
  onSelectRow,
  onHideListing,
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
        const cover = sharpPhotoUrl(row.representativeImageUrl || row.image);
        const registrant = getRegistrantSummaryLine(row.registrant);
        const title = row.title?.trim() || '(제목 없음)';
        const loc = row.address?.trim() ? row.address.trim().slice(0, 80) : '—';
        const { areaLabel } = getListingStripFields(row);
        const statusLabel = listingStatusLabel(row, variant);
        const inMatch = listingHasMatch(row);
        const partner = String(row.posting?.matchCounterpartName || '').trim();
        const urgent = row.posting?.isUrgent;

        if (variant === 'live') {
          return (
            <div
              key={row.id}
              onClick={() => onSelectRow(row)}
              className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
            >
              <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                  {cover ? (
                    <img src={cover} alt="" className="h-full w-full object-cover" decoding="async" />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-amber-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
                    >
                      <Building2 className="text-amber-200/85" size={22} strokeWidth={1.75} aria-hidden />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{registrant}</h4>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                      {row.kind}
                    </span>
                    <span className="flex min-w-0 max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                      <MapPin size={9} /> {loc}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center justify-self-stretch gap-2 py-1">
                <div className="flex max-w-full flex-nowrap items-center justify-center gap-x-1 overflow-x-auto text-[10px] font-bold tabular-nums leading-tight text-amber-100/95">
                  <Navigation size={11} className="shrink-0 opacity-80" aria-hidden />
                  <span className="shrink-0 text-amber-300/95">{statusLabel}</span>
                  {urgent ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[9px] text-orange-200/90">
                      · <Zap size={9} /> 긴급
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
                        variant={inMatch ? 'match' : 'default'}
                        chevronCount={3}
                        iconSize={15}
                      />
                    </div>
                    <div className="flex justify-center text-center">
                      <span
                        className={`inline-flex text-[10px] font-bold whitespace-nowrap shadow-md ${
                          inMatch
                            ? 'rounded-full border border-amber-400/55 bg-amber-600/35 px-3 py-1 text-amber-50'
                            : 'rounded-full border border-dashed border-white/20 bg-black/45 px-3 py-1 tracking-wide text-white/70'
                        }`}
                      >
                        {inMatch ? '매칭 진행' : '등록 대기'}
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

              <div className="flex min-h-0 min-w-0 items-center justify-end justify-self-stretch">
                <div className="flex w-full max-w-full items-center justify-end gap-3 animate-[slideInRight_0.3s_ease-out]">
                  <div className="min-w-0 text-right">
                    <h4 className="truncate text-sm font-bold text-amber-200">{row.amountSummary || '—'}</h4>
                    <p className="mt-1 truncate text-[10px] font-bold text-white/45">
                      {partner || areaLabel || '신청자 대기'}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
                      <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                        {partner ? '매칭 상대' : '금액 · 면적'}
                      </span>
                      {onHideListing && variant === 'live' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onHideListing(row);
                          }}
                          className="shrink-0 rounded-md border border-rose-400/35 bg-rose-950/40 px-2 py-0.5 text-[9px] font-bold text-rose-200/90 transition hover:border-rose-400/55 hover:bg-rose-900/50"
                        >
                          숨김
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg ${tgtBorder}`}
                  >
                    <Building2 className="text-amber-200/75" size={22} strokeWidth={1.65} aria-hidden />
                  </div>
                </div>
              </div>
            </div>
          );
        }

        const whenIso = row.registeredAt?.trim() || '';
        const whenLine = whenIso ? formatKoreanDetailedDateTime(whenIso) : '—';

        return (
          <div
            key={row.id}
            onClick={() => onSelectRow(row)}
            className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
          >
            <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                {cover ? (
                  <img src={cover} alt="" className="h-full w-full object-cover" decoding="async" />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-emerald-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
                  >
                    <Building2 className="text-emerald-200/85" size={22} strokeWidth={1.75} aria-hidden />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{registrant}</h4>
                <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                    {row.kind}
                  </span>
                  <span className="flex min-w-0 max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                    <MapPin size={9} /> {loc}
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
                      {statusLabel}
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
                  <h4 className="truncate text-sm font-bold text-amber-200">{row.amountSummary || '—'}</h4>
                  <p className="mt-1 truncate text-[10px] font-bold text-white/50">{partner || title}</p>
                  <div className="mt-1 flex justify-end">
                    <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                      확정 금액 · 상대
                    </span>
                  </div>
                </div>
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-emerald-950/90 to-slate-950 shadow-lg ${tgtBorder}`}
                >
                  <Building2 className="text-emerald-200/80" size={22} strokeWidth={1.65} aria-hidden />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-white/35">
          <Building2 className="h-10 w-10 opacity-40" strokeWidth={1.5} />
          <span className="text-xs font-bold">
            {variant === 'live' ? '진행 중인 부동산 등록이 없습니다.' : '표시할 완료 건이 없습니다.'}
          </span>
        </div>
      ) : null}
    </>
  );
};

export default RealEstateTacticalRows;
