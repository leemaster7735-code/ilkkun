import React from 'react';
import { MapPin, Store, Zap } from 'lucide-react';
import JobLocationMap from '../../common/map/JobLocationMap';
import type { RealEstateAdminListing } from '../data/mockRealEstateListings';

const MAP_SLOT_HEIGHT = '240px';

function formatCurrencyAdmin(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '-';
  const s = String(value).trim();
  if (s === '협의') return '협의';
  if (!s) return '-';
  const digits = s.replace(/\D/g, '');
  if (!digits) return s;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function hasVal(v: string | number | null | undefined): boolean {
  return v != null && String(v).trim() !== '';
}

function toSafeDisplaySrc(src: string): string {
  const value = String(src || '');
  if (value.startsWith('data:') || value.startsWith('blob:')) return value;
  return `${value}${value.includes('?') ? '&' : '?'}auto=format&fit=crop&w=1600&q=95`;
}

/** 모바일 StoreTransferDetailModal 연료 pill 과 동일하게 맞춤 */
function resolveStoreGasType(listing: RealEstateAdminListing): '도시가스' | 'LPG' | '없음' | null {
  const raw = (listing.storeGasType || '').trim();
  if (raw === '도시가스' || raw === 'LPG' || raw === '없음') return raw;
  const f = `${listing.fuelType || ''}`;
  if (/LPG/i.test(f)) return 'LPG';
  if (/없음|미설치|해당\s*없/i.test(f)) return '없음';
  if (/도시\s*가스|도시가스/.test(f)) return '도시가스';
  if (/가스/i.test(f) && !/LPG/i.test(f)) return '도시가스';
  return null;
}

function resolveContractType(listing: RealEstateAdminListing): string {
  const c = (listing.storeContractType || listing.storeLeaseType || '').trim();
  if (c) return c;
  const s = (listing.contractSummary || '').trim();
  if (s.includes('매매')) return '매매';
  if (s.includes('전세')) return '전세';
  if (s.includes('월세') || s.includes('임대')) return '월세';
  return '';
}

function parseAreaFromLabel(label: string | undefined): { m2: string; pyeong: string } {
  if (!label) return { m2: '', pyeong: '' };
  const m = label.match(/([\d.,]+)\s*[㎡m²]/i);
  const p = label.match(/약\s*([\d.,]+)\s*평/) || label.match(/[(（]\s*약\s*([\d.,]+)\s*평/) || label.match(/([\d.,]+)\s*평/);
  return {
    m2: m ? String(m[1]).replace(/,/g, '') : '',
    pyeong: p ? String(p[1]).replace(/,/g, '') : '',
  };
}

export interface RealEstateMobileStoreDetailBodyProps {
  listing: RealEstateAdminListing;
  /** false면 하단 지도 블록 생략(모달에서 전체 폭 지도로 분리할 때) */
  showMap?: boolean;
}

/**
 * 모바일 `StoreTransferDetailModal` — 부동산·점포임대(비-폐업제품) 스크롤 본문과 동일 UI.
 * 읽기 전용(수정·채팅·거래 버튼 없음).
 */
const RealEstateMobileStoreDetailBody: React.FC<RealEstateMobileStoreDetailBodyProps> = ({ listing, showMap = true }) => {
  const gas = resolveStoreGasType(listing);
  const contractType = resolveContractType(listing);
  const parsed = parseAreaFromLabel(listing.areaLabel);
  const m2Raw =
    listing.storeAreaM2 !== undefined && listing.storeAreaM2 !== null && String(listing.storeAreaM2).trim() !== ''
      ? String(listing.storeAreaM2)
      : parsed.m2;
  const pyeongRaw =
    listing.storeAreaPyeong !== undefined &&
    listing.storeAreaPyeong !== null &&
    String(listing.storeAreaPyeong).trim() !== ''
      ? String(listing.storeAreaPyeong)
      : parsed.pyeong;
  const hasStructuredArea = Boolean((m2Raw && m2Raw !== '') || (pyeongRaw && pyeongRaw !== ''));

  const mainImage = listing.storeMainPhoto || listing.representativeImageUrl || listing.image;
  const extraPhotos = Array.isArray(listing.storeExtraPhotos) ? listing.storeExtraPhotos.filter(Boolean) : [];
  const extraPhotoNotes = Array.isArray(listing.storeExtraPhotoNotes) ? listing.storeExtraPhotoNotes : [];
  const deliveryNote = (listing.storeDeliveryNote || '').trim() || (listing.message || '').trim();

  let keyMoneyDisplay: string | null = null;
  if (listing.storeKeyMoneyNegotiable) keyMoneyDisplay = '협의';
  else if (hasVal(listing.storeKeyMoney)) keyMoneyDisplay = formatCurrencyAdmin(listing.storeKeyMoney);

  const mgmtFee = hasVal(listing.storeManagementFee)
    ? formatCurrencyAdmin(listing.storeManagementFee)
    : null;

  const isUrgent = !!listing.posting?.isUrgent;

  return (
    <>
      <div className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-lg font-black tracking-tight text-white">{listing.title}</h3>
          {isUrgent ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-400">
              <Zap size={12} className="fill-rose-400" /> 긴급
            </span>
          ) : null}
        </div>
        {mainImage ? (
          <div className="space-y-4">
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-900/90 shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-amber-300/20">
              <img
                src={toSafeDisplaySrc(mainImage)}
                alt=""
                className="h-full w-full object-contain object-center"
                style={{ imageRendering: 'auto' }}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).onerror = null;
                  (e.currentTarget as HTMLImageElement).src =
                    'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1600&auto=format&fit=crop&q=95';
                }}
              />
            </div>
            {deliveryNote ? (
              <div className="rounded-xl bg-gradient-to-b from-slate-800/45 to-slate-900/50 px-4 py-3 ring-1 ring-cyan-400/20">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300/95">부동산 내용</p>
                <p className="text-sm leading-relaxed text-white/90">{deliveryNote}</p>
              </div>
            ) : null}

            {extraPhotos.map((src: string, idx: number) => (
              <div key={idx} className="space-y-2">
                <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-900/90 shadow-[0_8px_24px_rgba(0,0,0,0.28)] ring-1 ring-white/15">
                  <img
                    src={toSafeDisplaySrc(src)}
                    alt=""
                    className="h-full w-full object-contain object-center"
                    style={{ imageRendering: 'auto' }}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).onerror = null;
                      (e.currentTarget as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1600&auto=format&fit=crop&q=95';
                    }}
                  />
                </div>
                <div className="rounded-xl bg-slate-800/35 px-4 py-2.5 ring-1 ring-white/10">
                  <p className="mb-1 text-[10px] font-bold text-amber-300/80">사진 {idx + 1} 내용</p>
                  <p className="text-sm leading-relaxed text-white/85">{String(extraPhotoNotes[idx] || '-')}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center rounded-2xl bg-slate-800/80 ring-1 ring-white/10">
            <Store size={64} className="text-white/20" />
          </div>
        )}
      </div>

      <div className="space-y-4 p-4 pb-6">
        <div className="rounded-xl bg-gradient-to-b from-slate-800/45 to-slate-900/50 px-4 py-3 ring-1 ring-cyan-400/20">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-cyan-300/95">연료유형</p>
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-lg px-2.5 py-1.5 text-[10px] font-medium ${
                gas === '도시가스' ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30' : 'text-white/40'
              }`}
            >
              도시가스
            </span>
            <span
              className={`rounded-lg px-2.5 py-1.5 text-[10px] font-medium ${
                gas === 'LPG' ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30' : 'text-white/40'
              }`}
            >
              LPG
            </span>
            <span
              className={`rounded-lg px-2.5 py-1.5 text-[10px] font-medium ${
                gas === '없음' ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30' : 'text-white/40'
              }`}
            >
              없음
            </span>
          </div>
          {!gas && listing.fuelType ? (
            <p className="mt-2 text-[11px] leading-relaxed text-white/55">등록 연료·조리: {listing.fuelType}</p>
          ) : null}
        </div>

        <div className="rounded-xl bg-gradient-to-b from-slate-800/45 to-slate-900/50 px-4 py-3 ring-1 ring-cyan-400/20">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300/95">면적</p>
          {hasStructuredArea ? (
            <p className="text-sm font-medium text-white">
              {m2Raw || '—'}m² ({pyeongRaw || '—'}평)
              {listing.areaLabel ? (
                <span className="mt-1 block text-[11px] font-normal text-white/45">{listing.areaLabel}</span>
              ) : null}
            </p>
          ) : listing.areaLabel ? (
            <p className="text-sm font-medium leading-relaxed text-white">{listing.areaLabel}</p>
          ) : (
            <p className="text-sm text-white/50">—</p>
          )}
        </div>

        <div className="rounded-xl bg-gradient-to-b from-slate-800/45 to-slate-900/50 px-4 py-3 ring-1 ring-cyan-400/20">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-cyan-300/95">계약 조건</p>
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-lg px-3 py-1.5 text-[10px] font-bold ${
                contractType === '매매' ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/30' : 'bg-white/5 text-white/40'
              }`}
            >
              매매
            </span>
            <span
              className={`rounded-lg px-3 py-1.5 text-[10px] font-bold ${
                contractType === '전세' ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/30' : 'bg-white/5 text-white/40'
              }`}
            >
              전세
            </span>
            <span
              className={`rounded-lg px-3 py-1.5 text-[10px] font-bold ${
                contractType === '월세' ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/30' : 'bg-white/5 text-white/40'
              }`}
            >
              월세
            </span>
          </div>
          {listing.contractSummary ? (
            <p className="mt-2 text-[11px] text-white/50">{listing.contractSummary}</p>
          ) : null}
        </div>

        <div
          className="rounded-2xl p-4"
          style={{
            background: 'linear-gradient(150deg, rgba(120,53,15,0.36) 0%, rgba(51,65,85,0.72) 45%, rgba(15,23,42,0.96) 100%)',
            border: '1px solid rgba(251,191,36,0.34)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 28px rgba(0,0,0,0.35)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[13px] font-black tracking-wide text-amber-100/95">금액 정보</p>
            <span className="rounded-full border border-amber-300/30 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200/90">
              PREMIUM
            </span>
          </div>
          <div className="space-y-2">
            {[
              { label: '매매금액', value: hasVal(listing.storeSaleAmount) ? formatCurrencyAdmin(listing.storeSaleAmount) : '-' },
              { label: '권리금금액', value: keyMoneyDisplay ?? '-' },
              { label: '보증금금액', value: hasVal(listing.storeDeposit) ? formatCurrencyAdmin(listing.storeDeposit) : '-' },
              { label: '월세금액', value: hasVal(listing.storeMonthlyRent) ? formatCurrencyAdmin(listing.storeMonthlyRent) : '-' },
              { label: '관리비금액', value: mgmtFee ?? '-' },
            ].map((row) => (
              <div key={row.label} className="rounded-xl border border-amber-200/15 bg-black/20 px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-[12px] font-bold text-amber-100/90">{row.label}</span>
                  <span
                    className="shrink-0 overflow-x-auto whitespace-nowrap text-right text-[15px] font-black font-mono tabular-nums text-amber-300"
                    style={{ minWidth: '18ch' }}
                  >
                    {row.value}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {listing.amountSummary ? (
            <p className="mt-3 text-[11px] text-amber-200/70">요약: {listing.amountSummary}</p>
          ) : null}
        </div>

        <div className="rounded-xl bg-gradient-to-b from-slate-800/45 to-slate-900/50 px-4 py-3 ring-1 ring-emerald-400/20">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-300/95">주소</p>
          <div className="flex items-start gap-2">
            <MapPin size={16} className="mt-0.5 shrink-0 text-emerald-400" />
            <p className="text-sm leading-snug break-words text-white/90">
              {String(listing.address || '')
                .replace(/\s*\(내\s*위치\)\s*/gi, '')
                .trim() || '주소 정보 없음'}
            </p>
          </div>
        </div>

        {showMap ? (
          <div className="w-full overflow-hidden rounded-2xl border border-white/10 shadow-lg">
            <JobLocationMap address={String(listing.address || '')} height={MAP_SLOT_HEIGHT} className="w-full min-w-0" />
          </div>
        ) : null}
      </div>
    </>
  );
};

export default RealEstateMobileStoreDetailBody;
