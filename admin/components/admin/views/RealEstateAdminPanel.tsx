import React, { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle, Calendar } from 'lucide-react';
import type { RealEstateAdminListing, RealEstateListingKind } from '../data/mockRealEstateListings';
import TacticalHudPanel from '../components/TacticalHudPanel';
import RealEstateTacticalRows from '../components/RealEstateTacticalRows';
import TacHudLiveRecruitingMark from '../components/TacHudLiveRecruitingMark';
import TacticalHudPagination from '../components/TacticalHudPagination';
import { TACTICAL_HUD_LIST_PAGE_SIZE, TACTICAL_HUD_PANEL_FRAME_CLASS } from '../constants/tacticalHudListSettings';
import { todayKeyKst } from '../../../utils/productAuctionAdmin';

export type RealEstateAdminPanelMode = 'progress' | 'completed' | 'all';

export interface RealEstateAdminPanelProps {
  listings: RealEstateAdminListing[];
  onOpenListing: (listing: RealEstateAdminListing) => void;
  /** 목록 행 「숨김」 — 관리자 목록에서 제거(soft-delete) */
  onHideListing?: (listing: RealEstateAdminListing) => void | Promise<void>;
  /**
   * - 'progress': 진행 중인 등록만 풀폭 표시 (사이드바: *등록)
   * - 'completed': 거래/매칭 완료된 등록만 풀폭 표시 (사이드바: *완료)
   * - 'all'(기본): 모든 등록을 단일 리스트로 표시(기존 호출 호환)
   */
  mode?: RealEstateAdminPanelMode;
}

/** posting.status 또는 isMatching 으로 "완료" 단계 여부 판정 */
function isCompletedListing(row: RealEstateAdminListing): boolean {
  const raw = (row.posting?.status || '').toString().trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  if (lower === 'completed' || lower === 'done' || lower === 'closed') return true;
  return (
    raw === '매칭완료' ||
    raw === '매칭확정' ||
    raw === '거래완료' ||
    raw === '계약완료' ||
    raw === '완료'
  );
}

type KindFilter = 'all' | RealEstateListingKind;

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [{ value: 'all', label: '전체' }];

function listingYmd(registeredAt: string): string {
  const d = registeredAt.trim();
  if (d.length >= 10) return d.slice(0, 10);
  return d;
}

const RealEstateAdminPanel: React.FC<RealEstateAdminPanelProps> = ({
  listings,
  onOpenListing,
  onHideListing,
  mode = 'all',
}) => {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [listPage, setListPage] = useState(1);

  const modeFiltered = useMemo(() => {
    if (mode === 'progress') return listings.filter((row) => !isCompletedListing(row));
    if (mode === 'completed') return listings.filter(isCompletedListing);
    return listings;
  }, [listings, mode]);

  const filtered = useMemo(() => {
    return modeFiltered.filter((row) => {
      if (kindFilter !== 'all' && row.kind !== kindFilter) return false;
      const rowY = listingYmd(row.registeredAt);
      const from = dateFrom.trim();
      const to = dateTo.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(from) && rowY < from) return false;
      if (/^\d{4}-\d{2}-\d{2}$/.test(to) && rowY > to) return false;
      return true;
    });
  }, [modeFiltered, kindFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / TACTICAL_HUD_LIST_PAGE_SIZE));

  useEffect(() => {
    setListPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setListPage(1);
  }, [dateFrom, dateTo, kindFilter, mode]);

  const paginatedRows = useMemo(() => {
    const p = Math.min(Math.max(1, listPage), totalPages);
    const start = (p - 1) * TACTICAL_HUD_LIST_PAGE_SIZE;
    return filtered.slice(start, start + TACTICAL_HUD_LIST_PAGE_SIZE);
  }, [filtered, listPage, totalPages]);

  const pageLabel = mode === 'completed' ? '부동산완료' : '부동산등록';
  const panelVariant: 'worker' | 'employer' = mode === 'completed' ? 'employer' : 'worker';
  const rowVariant: 'live' | 'completed' = mode === 'completed' ? 'completed' : 'live';
  const countChipClass =
    mode === 'completed'
      ? 'border-emerald-500/25 text-emerald-100/95'
      : 'border-cyan-500/25 text-cyan-100/95';
  const paginationAccent = mode === 'completed' ? 'emerald' : 'cyan';
  const rootClassName =
    mode === 'completed'
      ? 'admin-page admin-real-estate admin-real_estate_completed'
      : 'admin-page admin-real-estate admin-real_estate_info';

  const headerDescription = (() => {
    if (mode === 'completed') {
      return (
        <>
          <span className="font-semibold text-emerald-200/90">부동산완료</span> 이력입니다. 우측 상단의 등록일 범위로
          완료·거래 건을 필터링해 정산·통계 자료로 활용하세요. 행을 누르면 등록·신청자 2열 상세가 열립니다.
        </>
      );
    }
    return (
      <>
        <span className="font-semibold text-amber-200/90">부동산등록</span>은{' '}
        <span className="text-cyan-200/90">심부름 진행</span>과 동일한 전술 HUD·양방향 행입니다. 행을 누르면
        등록·신청자 2열 상세 모달이 열립니다.
      </>
    );
  })();

  const dateFilterBadge = (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
        <Calendar size={14} className="shrink-0 text-white/45" aria-hidden />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
          aria-label="등록일 시작"
        />
        <span className="text-white/40">~</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="w-[118px] border-0 bg-transparent text-[10px] text-white outline-none sm:text-[11px]"
          aria-label="등록일 종료"
        />
      </div>
      <button
        type="button"
        onClick={() => {
          setDateFrom('');
          setDateTo('');
        }}
        className="shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-black text-white/80 hover:bg-white/10 sm:text-[11px]"
      >
        날짜 초기화
      </button>
      {mode === 'completed' ? (
        <button
          type="button"
          onClick={() => {
            const t = todayKeyKst();
            setDateFrom(t);
            setDateTo(t);
          }}
          className="shrink-0 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-black text-emerald-100 hover:bg-emerald-500/25 sm:text-[11px]"
        >
          오늘
        </button>
      ) : null}
      <TacHudLiveRecruitingMark className="shrink-0" />
    </div>
  );

  const kindFilterBadge =
    KIND_OPTIONS.length > 1 ? (
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-1">
        {KIND_OPTIONS.map((opt) => {
          const active = kindFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setKindFilter(opt.value)}
              className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition sm:text-[11px] ${
                active ? 'bg-white/20 text-white ring-1 ring-white/40' : 'text-white/70 hover:bg-white/10'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    ) : null;

  if (mode === 'all') {
    return (
      <div className={`${rootClassName} flex flex-col gap-6 animate-[fadeIn_0.5s_ease-out]`}>
        <div className="rounded-2xl border border-white/10 bg-slate-900/40 px-4 py-3 text-xs text-white/55">
          {headerDescription}
        </div>
        <TacticalHudPanel
          variant={panelVariant}
          title={
            <>
              <span className="whitespace-nowrap">{pageLabel}</span>
              <span
                className={`inline-flex max-w-full items-center rounded-md border bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums sm:text-[11px] ${countChipClass}`}
              >
                {filtered.length}건
              </span>
            </>
          }
          titleIcon={<Building2 size={22} strokeWidth={2.2} />}
          badge={dateFilterBadge}
          className={TACTICAL_HUD_PANEL_FRAME_CLASS}
          footer={
            <TacticalHudPagination
              accent={paginationAccent}
              page={listPage}
              totalPages={totalPages}
              totalItems={filtered.length}
              onPrev={() => setListPage((p) => Math.max(1, p - 1))}
              onNext={() => setListPage((p) => Math.min(totalPages, p + 1))}
            />
          }
        >
          <RealEstateTacticalRows
            variant={rowVariant}
            rows={paginatedRows}
            onSelectRow={onOpenListing}
            onHideListing={onHideListing}
          />
        </TacticalHudPanel>
      </div>
    );
  }

  return (
    <div className={`${rootClassName} flex flex-col gap-6 animate-[fadeIn_0.5s_ease-out]`}>
      <div className="rounded-2xl border border-white/10 bg-slate-900/40 px-4 py-3 text-xs text-white/55">
        {headerDescription}
      </div>

      <div className="grid grid-cols-1 items-stretch gap-8">
        <TacticalHudPanel
          variant={panelVariant}
          title={
            <>
              <span className="whitespace-nowrap">{pageLabel}</span>
              <span
                className={`inline-flex max-w-full items-center rounded-md border bg-black/25 px-2 py-0.5 text-[10px] font-bold tabular-nums sm:text-[11px] ${countChipClass}`}
              >
                {filtered.length}건
              </span>
            </>
          }
          titleIcon={
            mode === 'completed' ? (
              <CheckCircle size={22} strokeWidth={2.2} />
            ) : (
              <Building2 size={22} strokeWidth={2.2} />
            )
          }
          badge={
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
              {kindFilterBadge}
              {dateFilterBadge}
            </div>
          }
          className={TACTICAL_HUD_PANEL_FRAME_CLASS}
          footer={
            <TacticalHudPagination
              accent={paginationAccent}
              page={listPage}
              totalPages={totalPages}
              totalItems={filtered.length}
              onPrev={() => setListPage((p) => Math.max(1, p - 1))}
              onNext={() => setListPage((p) => Math.min(totalPages, p + 1))}
            />
          }
        >
          <RealEstateTacticalRows
            variant={rowVariant}
            rows={paginatedRows}
            onSelectRow={onOpenListing}
            onHideListing={onHideListing}
          />
        </TacticalHudPanel>
      </div>
    </div>
  );
};

export default RealEstateAdminPanel;
