import React from 'react';
import { Gavel, MapPin, Package } from 'lucide-react';
import RoadArrow from './RoadArrow';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import { formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import {
  auctionEndOfDayMs,
  completionTimestampMs,
  formatAuctionCountdown,
  formatWonFromDigits,
  getAuctionCurrentDigits,
  getAuctionListingEndIso,
  getAuctionStartDigits,
  outcomeLabel,
} from '../../../utils/productAuctionAdmin';

function rowTitle(row: Record<string, unknown>): string {
  const t = String(row.title ?? row.topicTitle ?? '').trim();
  return t || '(제목 없음)';
}

function rowStoreLabel(row: Record<string, unknown>): string {
  const s = String(row.sellerStoreName ?? row.name ?? '').trim();
  return s || '—';
}

function rowLoc(row: Record<string, unknown>): string {
  const a = String(row.address ?? '').trim();
  return a ? a.slice(0, 80) : '—';
}

function rowImage(row: Record<string, unknown>): string {
  const imgs = row.images as Record<string, unknown> | undefined;
  const fromNested = imgs && typeof imgs === 'object' ? String(imgs.storePhoto ?? '').trim() : '';
  return String(row.sellerStorePhoto ?? row.image ?? fromNested ?? '').trim();
}

export type ProductAuctionTacticalRowsProps = {
  variant: 'live' | 'completed';
  rows: Record<string, unknown>[];
  nowMs: number;
  onSelectRow: (row: Record<string, unknown>) => void;
};

const ProductAuctionTacticalRows: React.FC<ProductAuctionTacticalRowsProps> = ({
  variant,
  rows,
  nowMs,
  onSelectRow,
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
        const img = sharpPhotoUrl(rowImage(row));
        const cat = String(row.category ?? '').trim() || '상품판매';
        const endIso = getAuctionListingEndIso(row);
        const endMs = endIso ? auctionEndOfDayMs(endIso) : null;
        const start = getAuctionStartDigits(row);
        const cur = getAuctionCurrentDigits(row);
        const startN = Number(String(start).replace(/\D/g, '')) || 0;
        const curN = Number(String(cur).replace(/\D/g, '')) || 0;
        const hasBid = curN > startN;
        const participants = Math.max(0, Math.floor(Number(row.auctionParticipantCount) || 0));

        if (variant === 'live') {
          const countdown =
            endMs != null ? formatAuctionCountdown(endMs, nowMs) : '마감일 확인 불가';
          const closed = endMs != null && endMs <= nowMs;

          return (
            <div
              key={String(row.id ?? '')}
              onClick={() => onSelectRow(row)}
              className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
            >
              <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                  {img ? (
                    <img src={img} alt="" className="h-full w-full object-cover" decoding="async" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/25">
                      <Package size={22} strokeWidth={1.5} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{rowStoreLabel(row)}</h4>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{rowTitle(row)}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                    {cat}
                  </span>
                  <span className="flex min-w-0 max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                      <MapPin size={9} /> {rowLoc(row)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center justify-self-stretch gap-2 py-1">
                <div
                  className={`flex max-w-full flex-nowrap items-center justify-center gap-x-1 gap-y-0 overflow-x-auto text-[10px] font-bold tabular-nums leading-tight tracking-tight ${
                    closed ? 'text-red-400' : 'text-amber-200/95'
                  }`}
                >
                  <Gavel size={11} className="shrink-0 opacity-80" aria-hidden />
                  <span className="shrink-0 text-amber-400/95">마감까지</span>
                  <span className="min-w-0 max-w-[min(100%,14rem)] shrink truncate font-mono text-[9px] text-amber-100/90">
                    {countdown}
                  </span>
                </div>
                <div className="flex min-h-0 min-w-0 flex-1 items-center px-0.5">
                  <div className="grid w-full min-h-0 min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-x-2">
                    <div className="flex min-h-0 min-w-0 items-center justify-end overflow-hidden" aria-hidden>
                      <RoadArrow
                        active
                        color="cyan"
                        direction="right"
                        variant="default"
                        chevronCount={3}
                        iconSize={15}
                      />
                    </div>
                    <div className="flex justify-center text-center">
                      <span
                        className={`inline-flex text-[10px] font-bold whitespace-nowrap shadow-md ${
                          hasBid
                            ? 'rounded-full border border-emerald-400 bg-emerald-600 px-3 py-1 text-white'
                            : 'rounded-full border border-dashed border-amber-400/55 bg-black/45 px-3 py-1 tracking-wide text-amber-100/95'
                        }`}
                      >
                        {hasBid ? '최고가 갱신' : '입찰 대기'}
                      </span>
                    </div>
                    <div className="flex min-h-0 min-w-0 items-center justify-start overflow-hidden" aria-hidden>
                      {hasBid ? (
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
                    <h4 className="truncate text-sm font-bold text-amber-200">{formatWonFromDigits(cur)}</h4>
                    <p className="mt-1 text-[10px] font-bold text-white/45">현재 최고가</p>
                    <div className="mt-1 flex items-center justify-end gap-2">
                      <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                        참여 {participants}명
                      </span>
                    </div>
                  </div>
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-amber-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
                  >
                    <Gavel className="text-amber-200/85" size={22} strokeWidth={1.75} aria-hidden />
                  </div>
                </div>
              </div>
            </div>
          );
        }

        /* completed */
        const ts = completionTimestampMs(row, nowMs);
        const whenIso = ts ? new Date(ts).toISOString() : '';
        const whenLine = whenIso ? formatKoreanDetailedDateTime(whenIso) : '—';
        const label = outcomeLabel(row, nowMs);
        const finalBid = String(row.auctionFinalBidDigits ?? '').replace(/\D/g, '');
        const priceDigits = finalBid || getAuctionCurrentDigits(row);
        const winner = String(row.auctionWinnerName ?? row.matchRequesterName ?? '').trim();

        return (
          <div
            key={String(row.id ?? row.matchOriginId ?? '')}
            onClick={() => onSelectRow(row)}
            className={`tac-hud-inner-row ${rowCls} group relative cursor-pointer items-stretch gap-2 py-1`}
          >
            <div className="flex min-h-0 min-w-0 items-center gap-3 justify-self-stretch">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/5">
                {img ? (
                  <img src={img} alt="" className="h-full w-full object-cover" decoding="async" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white/25">
                    <Package size={22} strokeWidth={1.5} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="flex items-center gap-2 truncate text-sm font-bold text-white">{rowStoreLabel(row)}</h4>
                <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{rowTitle(row)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${chipCls}`}>
                    {cat}
                  </span>
                  <span className="flex min-w-0 max-w-[min(100%,10rem)] items-center gap-1 truncate text-[9px] text-white/50">
                    <MapPin size={9} /> {rowLoc(row)}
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
                  <h4 className="truncate text-sm font-bold text-amber-200">{formatWonFromDigits(priceDigits)}</h4>
                  <p className="mt-1 truncate text-[10px] font-bold text-white/50">
                    {winner ? winner : '낙찰자 정보 없음'}
                  </p>
                  <div className="mt-1 flex justify-end">
                    <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-bold text-white/55">
                      최종 금액
                    </span>
                  </div>
                </div>
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-br from-emerald-950/80 to-slate-900 shadow-lg ${tgtBorder}`}
                >
                  <Gavel className="text-emerald-200/85" size={22} strokeWidth={1.75} aria-hidden />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-white/35">
          <Gavel className="h-10 w-10 opacity-40" strokeWidth={1.5} />
          <span className="text-xs font-bold">
            {variant === 'live' ? '진행 중인 경매가 없습니다.' : '표시할 완료 건이 없습니다.'}
          </span>
        </div>
      ) : null}
    </>
  );
};

export default ProductAuctionTacticalRows;
