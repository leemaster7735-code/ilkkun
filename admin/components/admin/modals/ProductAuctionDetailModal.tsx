import React from 'react';
import { Gavel, MapPin, Package, UserCircle2 } from 'lucide-react';
import { formatFullDateTime, formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import {
  completionDayKeyKst,
  completionTimestampMs,
  formatWonFromDigits,
  getAuctionCurrentDigits,
  getAuctionListingEndIso,
  getAuctionListingStartIso,
  getAuctionStartDigits,
  isProductAuctionMatchHistoryRow,
  outcomeLabel,
} from '../../../utils/productAuctionAdmin';
import {
  LiveMatchDetailColumn,
  LiveMatchDetailIntro,
  LiveMatchDetailShell,
} from './liveMatchDetailShared';

export type ProductAuctionDetailContext = 'live' | 'completed';

export interface ProductAuctionDetailModalProps {
  row: Record<string, unknown> | null;
  onClose: () => void;
  context: ProductAuctionDetailContext;
  nowMs: number;
}

function rowTitle(row: Record<string, unknown>): string {
  const t = String(row.title ?? row.topicTitle ?? '').trim();
  return t || '(제목 없음)';
}

function rowStoreLabel(row: Record<string, unknown>): string {
  const s = String(row.sellerStoreName ?? row.name ?? '').trim();
  return s || '—';
}

function rowImage(row: Record<string, unknown>): string {
  const imgs = row.images as Record<string, unknown> | undefined;
  const fromNested = imgs && typeof imgs === 'object' ? String(imgs.storePhoto ?? '').trim() : '';
  return String(row.sellerStorePhoto ?? row.image ?? fromNested ?? '').trim();
}

function FieldBlock({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-800/40 px-5 py-4">
      <p className="lmd-field-label text-[14px] font-bold uppercase tracking-wider text-white/40">{label}</p>
      <p className="mt-2 break-words text-lg font-semibold text-white/90">{value}</p>
    </div>
  );
}

function modalTitle(context: ProductAuctionDetailContext): string {
  return context === 'live' ? '상품판매등록상세' : '상품판매완료상세';
}

const ProductAuctionDetailModal: React.FC<ProductAuctionDetailModalProps> = ({
  row,
  onClose,
  context,
  nowMs,
}) => {
  if (!row) return null;

  const img = sharpPhotoUrl(rowImage(row));
  const start = getAuctionStartDigits(row);
  const cur = getAuctionCurrentDigits(row);
  const finalBid = String(row.auctionFinalBidDigits ?? '').replace(/\D/g, '');
  const priceLine = finalBid ? formatWonFromDigits(finalBid) : formatWonFromDigits(cur);
  const participants = Math.max(0, Math.floor(Number(row.auctionParticipantCount) || 0));
  const winner = String(row.auctionWinnerName ?? row.matchRequesterName ?? '').trim();
  const startIso = getAuctionListingStartIso(row);
  const endIso = getAuctionListingEndIso(row);
  const addr = String(row.address ?? '').trim();
  const desc = String(row.description ?? row.detail ?? row.content ?? '').trim();
  const cat = String(row.category ?? '').trim();
  const status = String(row.status ?? '').trim();
  const oid = String(row.matchOriginId ?? '').trim();
  const id = String(row.id ?? '').trim();
  const ts = completionTimestampMs(row, nowMs);
  const whenLine = ts ? formatKoreanDetailedDateTime(new Date(ts).toISOString()) : '—';
  const dayKst = completionDayKeyKst(row, nowMs);
  const mh = isProductAuctionMatchHistoryRow(row);
  const label = outcomeLabel(row, nowMs);

  const headerSubtitle = [cat, rowStoreLabel(row), rowTitle(row)].filter(Boolean).join(' · ');

  const metaParts = [
    startIso ? `노출 시작 ${startIso}` : null,
    endIso ? `노출 종료 ${endIso}` : null,
    context === 'completed' && dayKst ? `완료일(한국) ${dayKst}` : null,
  ].filter(Boolean);
  const metaLine = metaParts.join(' · ');

  return (
    <LiveMatchDetailShell
      titleId="product-auction-detail-title"
      title={modalTitle(context)}
      subtitle={headerSubtitle || '상품판매'}
      metaLine={metaLine || null}
      icon={Gavel}
      iconClassName="border-amber-400/30 bg-amber-500/15 text-amber-100"
      onClose={onClose}
    >
      <LiveMatchDetailColumn
        accentClass="text-cyan-100"
        gradientClass="bg-gradient-to-r from-cyan-900/40 to-transparent"
        label="등록·상품 정보"
        description="판매 등록 글 · 등록 회원·상품 내역"
        intro={
          <LiveMatchDetailIntro>
            모바일 상품판매(폐업제품) 등록 데이터를 관리자에서 조회 전용으로 표시합니다.
          </LiveMatchDetailIntro>
        }
      >
        <div className="mb-4 flex gap-5 rounded-2xl border border-white/10 bg-slate-800/45 p-5">
          <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            {img ? (
              <img src={img} alt="" className="h-full w-full object-cover" decoding="async" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white/25">
                <Package size={54} strokeWidth={1.35} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="lmd-field-label text-base font-bold text-white/45">상호 · 등록명</p>
            <p className="mt-1.5 truncate text-xl font-bold text-white">{rowStoreLabel(row)}</p>
            <p className="mt-3 lmd-field-label text-base font-bold text-white/45">글 제목</p>
            <p className="mt-1 text-lg font-semibold leading-snug text-white/90">{rowTitle(row)}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldBlock label="카테고리" value={cat || '—'} />
          <FieldBlock label="상태" value={status || '—'} />
          <FieldBlock label="시작가" value={formatWonFromDigits(start)} />
          <FieldBlock label="주소" value={addr || '—'} />
          <FieldBlock label="글 ID" value={id || oid || '—'} />
          {mh ? <FieldBlock label="원본 글 ID (진행내역)" value={oid || '—'} /> : null}
          {row.createdAt ? (
            <FieldBlock label="등록 시각" value={formatFullDateTime(String(row.createdAt))} />
          ) : null}
        </div>
        {desc ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-slate-800/40 px-5 py-4">
            <p className="lmd-field-label text-[14px] font-bold uppercase tracking-wider text-white/40">상세 설명</p>
            <p className="mt-3 whitespace-pre-wrap text-lg leading-relaxed text-white/80">{desc}</p>
          </div>
        ) : null}
      </LiveMatchDetailColumn>

      <LiveMatchDetailColumn
        accentClass="text-violet-100"
        gradientClass="bg-gradient-to-r from-violet-900/40 to-transparent"
        label="입찰·낙찰 정보"
        description="현재가 · 참여 · 낙찰 결과(있을 때)"
        intro={
          <LiveMatchDetailIntro>
            {context === 'completed'
              ? winner
                ? `낙찰(신청) 표시명: ${winner} · 처리 결과 ${label}`
                : `처리 결과 ${label} · 참여 ${participants}명`
              : `현재 표시가 ${formatWonFromDigits(cur)} · 참여 ${participants}명`}
          </LiveMatchDetailIntro>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldBlock label="현재 표시가(최고가)" value={formatWonFromDigits(cur)} />
          <FieldBlock label="참여 인원" value={`${participants}명`} />
          <FieldBlock
            label="마감까지(실시간)"
            value={endIso ? `${endIso} 23:59:59 기준(모바일과 동일)` : '—'}
          />
          {context === 'completed' ? (
            <>
              <FieldBlock label="처리 결과" value={label} />
              <FieldBlock label="최종 금액" value={priceLine} />
              <FieldBlock label="완료 시각(표시)" value={whenLine} />
              <FieldBlock label="낙찰(신청) 표시명" value={winner || '—'} />
            </>
          ) : null}
        </div>
        {context === 'completed' && !winner ? (
          <div className="mt-4 flex min-h-[min(28vh,220px)] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-slate-900/40 px-6 py-10 text-center">
            <UserCircle2 size={40} className="text-white/20" />
            <p className="lmd-empty-title font-bold text-white/55">낙찰자 정보 없음</p>
            <p className="lmd-empty-desc max-w-md leading-relaxed text-white/35">
              낙찰·신청자 이름이 API에 포함되면 이 영역에 표시됩니다.
            </p>
          </div>
        ) : null}
        {addr ? (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-800/35 px-5 py-4 text-base text-white/55">
            <MapPin size={24} className="mt-0.5 shrink-0 text-violet-300/80" aria-hidden />
            <span className="min-w-0 break-words">{addr}</span>
          </div>
        ) : null}
      </LiveMatchDetailColumn>
    </LiveMatchDetailShell>
  );
};

export default ProductAuctionDetailModal;
