import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Star,
  Search,
  CalendarRange,
  Loader2,
  Pencil,
  Trash2,
  X,
  Save,
  ChevronRight,
} from 'lucide-react';
import AdminToast from '../common/AdminToast';
import type { AdminToastVariant } from '../common/AdminToast';
import MemberSignupReadOnlyDetail from '../member/MemberSignupReadOnlyDetail';
import {
  formatCompanyMemberNoDisplay,
  formatPersonalMemberNoDisplay,
} from '../utils/memberSignupAdminDisplay';
import { mapRemoteSignupToUserRegistration } from '../../../services/admin/memberSignupApi';
import type { UserRegistrationData } from '../../../types';
import {
  deleteAdminMemberReview,
  fetchAdminMemberRatingDetail,
  fetchAdminMemberRatingSummary,
  isMemberRatingAdminApiEnabled,
  patchAdminMemberReview,
  type AdminMemberRatingDetailResponse,
  type AdminMemberRatingSummaryRow,
  type AdminMemberReviewRow,
} from '../../../services/admin/memberRatingAdminApi';

type MemberFilter = 'all' | 'Worker' | 'Employer';
type RatingAccent = 'amber' | 'cyan' | 'violet';

const PAGE_SIZE = 30;

const RATING_ACCENT: Record<
  RatingAccent,
  { star: string; starHalf: string; starEmpty: string; text: string; badgeBorder: string; badgeBg: string }
> = {
  amber: {
    star: 'fill-amber-400 text-amber-400',
    starHalf: 'fill-amber-400/45 text-amber-400/70',
    starEmpty: 'text-white/15',
    text: 'text-amber-100',
    badgeBorder: 'border-2 border-amber-500/65',
    badgeBg: 'bg-amber-950/35',
  },
  cyan: {
    star: 'fill-cyan-400 text-cyan-400',
    starHalf: 'fill-cyan-400/45 text-cyan-400/70',
    starEmpty: 'text-white/15',
    text: 'text-cyan-100',
    badgeBorder: 'border-2 border-cyan-500/65',
    badgeBg: 'bg-cyan-950/35',
  },
  violet: {
    star: 'fill-violet-400 text-violet-400',
    starHalf: 'fill-violet-400/45 text-violet-400/70',
    starEmpty: 'text-white/15',
    text: 'text-violet-100',
    badgeBorder: 'border-2 border-violet-500/65',
    badgeBg: 'bg-violet-950/35',
  },
};

function todayYmdLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ratingToScore(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(Number(v))) return 0;
  return Math.min(5, Math.max(0, Number(v)));
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '—';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function memberNoLabel(row: AdminMemberRatingSummaryRow): string {
  if (row.memberNo) return row.memberNo;
  return row.role === 'Employer'
    ? formatCompanyMemberNoDisplay(undefined)
    : formatPersonalMemberNoDisplay(undefined);
}

function nameColumnLabel(row: AdminMemberRatingSummaryRow): string {
  if (row.role === 'Employer') return row.tradeName || row.displayName || '—';
  return row.name || row.displayName || '—';
}

function mapDetailMember(json: AdminMemberRatingDetailResponse): UserRegistrationData | null {
  return mapRemoteSignupToUserRegistration(json.member);
}

function sourceMenuBadges(label: string | undefined) {
  const text = String(label || '—').trim() || '—';
  if (text === '—') {
    return <span className="text-white/35">—</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {text.split(',').map((part) => {
        const m = part.trim();
        if (!m) return null;
        return (
          <span
            key={m}
            className="inline-flex rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-100"
          >
            {m}
          </span>
        );
      })}
    </span>
  );
}

function starClassForIndex(score: number, index: number, accent: RatingAccent): string {
  const palette = RATING_ACCENT[accent];
  const pos = index + 1;
  if (score >= pos) return palette.star;
  if (score >= pos - 0.5) return palette.starHalf;
  return palette.starEmpty;
}

function RatingScoreDisplay({
  value,
  accent = 'amber',
  size = 13,
  compact = false,
}: {
  value: number | null | undefined;
  accent?: RatingAccent;
  size?: number;
  compact?: boolean;
}) {
  const score = ratingToScore(value);
  const palette = RATING_ACCENT[accent];
  return (
    <span className={`inline-flex items-center gap-1 ${compact ? '' : 'min-w-[7rem]'}`}>
      <span className="inline-flex items-center gap-px" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} size={size} className={starClassForIndex(score, i, accent)} strokeWidth={1.75} />
        ))}
      </span>
      <span className={`font-mono text-[11px] font-bold tabular-nums ${palette.text}`}>
        {score.toFixed(1)}
      </span>
    </span>
  );
}

function RatingSummaryBadge({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | null | undefined;
  accent: RatingAccent;
}) {
  const palette = RATING_ACCENT[accent];
  return (
    <span
      className={`inline-flex flex-col gap-1 rounded-xl px-3 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] ${palette.badgeBorder} ${palette.badgeBg}`}
    >
      <span className="text-[10px] font-bold uppercase tracking-wide text-white/45">{label}</span>
      <RatingScoreDisplay value={value} accent={accent} size={12} compact />
    </span>
  );
}

export default function RatingAdminPanel() {
  const [apiOn] = useState(() => isMemberRatingAdminApiEnabled());
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedLoginId, setSelectedLoginId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AdminMemberRatingSummaryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [date, setDate] = useState(() => todayYmdLocal());
  const [todayOnly, setTodayOnly] = useState(false);
  const [q, setQ] = useState('');
  const [memberType, setMemberType] = useState<MemberFilter>('all');
  const [detail, setDetail] = useState<AdminMemberRatingDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<AdminMemberReviewRow | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<AdminMemberReviewRow | null>(null);
  const [toast, setToast] = useState<{ open: boolean; variant: AdminToastVariant; message: string }>({
    open: false,
    variant: 'success',
    message: '',
  });

  const showToast = useCallback((variant: AdminToastVariant, message: string) => {
    setToast({ open: true, variant, message });
  }, []);

  const loadList = useCallback(async () => {
    if (!apiOn) return;
    setLoading(true);
    try {
      const res = await fetchAdminMemberRatingSummary({
        date,
        q: q.trim() || undefined,
        memberType,
        todayOnly,
        offset,
        limit: PAGE_SIZE,
      });
      setItems(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (e) {
      console.warn('[RatingAdminPanel] list load failed', e);
      setItems([]);
      setTotal(0);
      showToast('error', '평점 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [apiOn, date, q, memberType, todayOnly, offset, showToast]);

  const loadDetail = useCallback(
    async (loginId: string) => {
      if (!apiOn) return;
      setDetailLoading(true);
      try {
        const res = await fetchAdminMemberRatingDetail(loginId, { date });
        setDetail(res);
      } catch (e) {
        console.warn('[RatingAdminPanel] detail load failed', e);
        setDetail(null);
        showToast('error', '평점 상세를 불러오지 못했습니다.');
      } finally {
        setDetailLoading(false);
      }
    },
    [apiOn, date, showToast],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (detailOpen && selectedLoginId) void loadDetail(selectedLoginId);
  }, [detailOpen, selectedLoginId, loadDetail]);

  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / PAGE_SIZE)), [total]);
  const pageIndex = Math.floor(offset / PAGE_SIZE) + 1;
  const detailUser = useMemo(() => (detail ? mapDetailMember(detail) : null), [detail]);

  const openDetail = (row: AdminMemberRatingSummaryRow) => {
    setSelectedLoginId(row.loginId);
    setDetail(null);
    setDetailOpen(true);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setSelectedLoginId(null);
    setDetail(null);
    setEditRow(null);
    setConfirmDelete(null);
    setZoomedImage(null);
    void loadList();
  };

  const openEdit = (row: AdminMemberReviewRow) => {
    setEditRow(row);
    setEditRating(row.rating);
    setEditComment(row.comment);
  };

  const refreshDetail = async () => {
    if (selectedLoginId) await loadDetail(selectedLoginId);
  };

  const handleSave = async () => {
    if (!editRow) return;
    setSaving(true);
    try {
      await patchAdminMemberReview(editRow.id, {
        rating: editRating,
        comment: editComment.trim(),
      });
      setEditRow(null);
      showToast('success', '리뷰가 수정되었습니다.');
      await refreshDetail();
    } catch (e) {
      console.warn('[RatingAdminPanel] save failed', e);
      showToast('error', '리뷰 수정에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const row = confirmDelete;
    if (!row) return;
    try {
      await deleteAdminMemberReview(row.id);
      setConfirmDelete(null);
      showToast('success', '리뷰가 삭제되었습니다.');
      await refreshDetail();
    } catch (e) {
      console.warn('[RatingAdminPanel] delete failed', e);
      showToast('error', '리뷰 삭제에 실패했습니다.');
    }
  };

  if (!apiOn) {
    return (
      <div className="admin-page admin-worker_rating_mgmt rounded-2xl border border-amber-500/30 bg-amber-950/20 p-8 text-center text-amber-100/90">
        회원 API(VITE_ADMIN_API_BASE_URL)가 설정되지 않았습니다.
      </div>
    );
  }

  return (
    <div className="admin-page admin-worker_rating_mgmt space-y-5 animate-[fadeIn_0.5s_ease-out]">
      <header className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-slate-900/80 via-amber-950/20 to-violet-950/20 px-5 py-4 shadow-[0_0_40px_rgba(245,158,11,0.08)] backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/30 to-orange-500/15 text-amber-100 shadow-inner">
            <Star size={22} strokeWidth={2.2} aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">평점관리</h2>
            <p className="mt-0.5 max-w-3xl text-[12px] leading-relaxed text-white/55 sm:text-[13px]">
              승인된 개인·기업 회원 전체 평점을 표시합니다. 목록 행을 클릭하면 상세 팝업이 열립니다.
            </p>
          </div>
        </div>
      </header>

      <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[9rem] flex-col gap-1 text-[11px] font-bold text-white/45">
            <span className="inline-flex items-center gap-1">
              <CalendarRange size={12} /> 기준일
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setOffset(0);
                setDate(e.target.value);
              }}
              className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
            />
          </label>
          <label className="flex min-w-[10rem] flex-col gap-1 text-[11px] font-bold text-white/45">
            <span>회원 구분</span>
            <select
              value={memberType}
              onChange={(e) => {
                setOffset(0);
                setMemberType(e.target.value as MemberFilter);
              }}
              className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
            >
              <option value="all">전체</option>
              <option value="Worker">개인회원</option>
              <option value="Employer">기업회원</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-[12px] text-white/70">
            <input
              type="checkbox"
              checked={todayOnly}
              onChange={(e) => {
                setOffset(0);
                setTodayOnly(e.target.checked);
              }}
              className="rounded border-white/20"
            />
            당일 리뷰 회원만
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-[11px] font-bold text-white/45">
            <span className="inline-flex items-center gap-1">
              <Search size={12} /> 회원 검색
            </span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setOffset(0);
                  void loadList();
                }
              }}
              placeholder="이름, 상호명, ID, 회원번호"
              className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-sm text-white placeholder:text-white/30"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setOffset(0);
              void loadList();
            }}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-sm font-bold text-cyan-100 hover:bg-cyan-500/25"
          >
            검색
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/25">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-white/45">
          <span>
            총 <strong className="text-white/80">{total.toLocaleString('ko-KR')}</strong>명 · 기준일{' '}
            <strong className="text-white/70">{date}</strong>
            {todayOnly ? ' (당일)' : ''}
          </span>
          {loading ? (
            <span className="inline-flex items-center gap-1 text-cyan-300/80">
              <Loader2 size={14} className="animate-spin" /> 불러오는 중…
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-[12px] text-white/85">
            <thead className="bg-white/[0.04] text-[10px] uppercase tracking-wide text-white/40">
              <tr>
                <th className="w-12 px-3 py-2">No</th>
                <th className="px-3 py-2">회원번호</th>
                <th className="px-3 py-2">성명 / 상호명</th>
                <th className="px-3 py-2">구분</th>
                <th className="px-3 py-2">현재평점</th>
                <th className="px-3 py-2">당일평점</th>
                <th className="px-3 py-2">최종평점</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && !loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-white/35">
                    표시할 회원이 없습니다.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={row.loginId}
                    className="cursor-pointer border-t border-white/[0.06] hover:bg-cyan-500/[0.06]"
                    onClick={() => openDetail(row)}
                  >
                    <td className="px-3 py-2.5 font-mono text-[11px] text-white/50">{row.rowNo ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-cyan-100/90">
                      {memberNoLabel(row)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-white">{nameColumnLabel(row)}</div>
                      <div className="text-[10px] text-white/40">{row.loginId}</div>
                    </td>
                    <td className="px-3 py-2.5">{sourceMenuBadges(row.sourceMenuLabel)}</td>
                    <td className="px-3 py-2.5">
                      <RatingScoreDisplay value={row.currentRating} accent="amber" />
                    </td>
                    <td className="px-3 py-2.5">
                      <RatingScoreDisplay value={row.todayRating} accent="cyan" />
                    </td>
                    <td className="px-3 py-2.5">
                      <RatingScoreDisplay value={row.finalRating ?? row.appliedRating} accent="violet" />
                    </td>
                    <td className="px-3 py-2.5 text-white/30">
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > PAGE_SIZE ? (
          <div className="flex items-center justify-center gap-3 border-t border-white/10 px-4 py-3 text-[12px]">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              className="rounded border border-white/15 px-3 py-1 disabled:opacity-30"
            >
              이전
            </button>
            <span className="text-white/50">
              {pageIndex} / {pageCount}
            </span>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset(offset + PAGE_SIZE)}
              className="rounded border border-white/15 px-3 py-1 disabled:opacity-30"
            >
              다음
            </button>
          </div>
        ) : null}
      </div>

      {detailOpen ? (
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDetail();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rating-detail-title"
            className="flex max-h-[92vh] w-full max-w-[min(96rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-amber-500/55 bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950/30 shadow-2xl shadow-black/60 ring-1 ring-amber-400/25"
          >
            <header className="flex shrink-0 flex-wrap items-start gap-3 border-b border-white/10 bg-black/40 px-4 py-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/80">평점관리 상세</p>
                <h3 id="rating-detail-title" className="mt-1 text-lg font-black text-white sm:text-xl">
                  {detailUser?.name || detail?.summary?.displayName || selectedLoginId || '회원 상세'}
                </h3>
                <p className="mt-1 text-[12px] text-white/45">
                  {memberNoLabel(
                    detail?.summary ?? {
                      loginId: selectedLoginId || '',
                      memberNo: null,
                      role: 'Worker',
                      displayName: '',
                      name: '',
                      tradeName: null,
                      currentRating: 0,
                      todayRating: 0,
                      finalRating: 0,
                      sourceMenuLabel: '—',
                      todayReviewCount: 0,
                      totalReviewCount: 0,
                    },
                  )}{' '}
                  · 기준일 {date}
                </p>
              </div>
              {detail?.summary ? (
                <div className="flex flex-wrap gap-2">
                  <RatingSummaryBadge label="현재평점" value={detail.summary.currentRating} accent="amber" />
                  <RatingSummaryBadge label="당일평점" value={detail.summary.todayRating} accent="cyan" />
                  <RatingSummaryBadge
                    label="최종평점"
                    value={detail.summary.finalRating ?? detail.summary.appliedRating}
                    accent="violet"
                  />
                </div>
              ) : null}
              <button
                type="button"
                onClick={closeDetail}
                className="rounded-lg border border-white/15 bg-white/5 p-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="닫기"
              >
                <X size={20} />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {detailLoading ? (
                <div className="flex items-center justify-center gap-2 py-24 text-white/50">
                  <Loader2 size={22} className="animate-spin text-cyan-400" /> 상세 불러오는 중…
                </div>
              ) : !detailUser ? (
                <div className="rounded-2xl border border-white/10 bg-black/25 py-16 text-center text-white/40">
                  회원 정보를 표시할 수 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <section className="overflow-hidden rounded-2xl border-2 border-cyan-500/60 bg-black/25 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.12)]">
                    <div className="border-b border-cyan-500/35 bg-cyan-950/30 px-4 py-3">
                      <h4 className="text-sm font-bold text-cyan-100">회원 가입 정보</h4>
                      <p className="text-[11px] text-white/45">가입 시 입력한 전체 프로필</p>
                    </div>
                    <div className="max-h-[min(52vh,36rem)] overflow-y-auto p-4">
                      <MemberSignupReadOnlyDetail
                        user={detailUser}
                        setZoomedImage={setZoomedImage}
                        intro={
                          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/55">
                            좌측은 회원가입 원본, 우측은 본인이 작성한 리뷰·평점 내역입니다.
                          </p>
                        }
                      />
                    </div>
                  </section>

                  <section className="overflow-hidden rounded-2xl border-2 border-amber-500/60 bg-black/25 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.12)]">
                    <div className="border-b border-amber-500/35 bg-amber-950/25 px-4 py-3">
                      <h4 className="text-sm font-bold text-amber-100">작성 리뷰·평점 내역</h4>
                      <p className="text-[11px] text-white/45">날짜별 · 건별 수정·삭제</p>
                    </div>
                    <div className="max-h-[min(52vh,36rem)] overflow-y-auto p-4">
                      {!detail?.reviewGroups?.length ? (
                        <p className="py-12 text-center text-sm text-white/35">작성한 리뷰가 없습니다.</p>
                      ) : (
                        <div className="space-y-5">
                          {detail.reviewGroups.map((group) => (
                            <div key={group.date} className="rounded-xl border border-white/10 bg-white/[0.02]">
                              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                                <span className="font-mono text-[12px] font-bold text-amber-100">{group.date}</span>
                                <span className="text-[10px] text-white/40">{group.items.length}건</span>
                              </div>
                              <ul className="divide-y divide-white/[0.06]">
                                {group.items.map((row) => (
                                  <li key={row.id} className="px-3 py-3">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <RatingScoreDisplay value={row.rating} accent="amber" size={12} compact />
                                          <span className="text-[10px] text-white/40">{formatWhen(row.createdAt)}</span>
                                        </div>
                                        <p className="mt-1 text-[12px] font-bold text-white/90">
                                          대상: {row.subjectName}
                                          <span className="ml-1 font-normal text-white/40">({row.subjectLoginId})</span>
                                          {row.sourceMenu ? (
                                            <span className="ml-2 inline-flex rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-100">
                                              {row.sourceMenu}
                                            </span>
                                          ) : null}
                                        </p>
                                        <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-white/70">
                                          {row.comment || '—'}
                                        </p>
                                      </div>
                                      <div className="inline-flex shrink-0 gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openEdit(row)}
                                          className="rounded border border-white/15 bg-white/5 p-1.5 text-white/70 hover:bg-white/10"
                                          title="수정"
                                        >
                                          <Pencil size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDelete(row)}
                                          className="rounded border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-200 hover:bg-rose-500/20"
                                          title="삭제"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              )}
            </div>

            <footer className="shrink-0 border-t border-white/10 bg-black/40 px-4 py-3 text-right sm:px-5">
              <button
                type="button"
                onClick={closeDetail}
                className="rounded-xl border border-white/15 bg-white/5 px-5 py-2 text-sm font-bold text-white/80 hover:bg-white/10"
              >
                닫기
              </button>
            </footer>
          </div>
        </div>
      ) : null}

      {zoomedImage ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomedImage(null)}
        >
          <img src={zoomedImage} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      ) : null}

      {editRow ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">리뷰 수정</h3>
                <p className="mt-1 text-[12px] text-white/50">대상: {editRow.subjectName}</p>
              </div>
              <button type="button" onClick={() => setEditRow(null)} className="rounded p-1 text-white/50 hover:bg-white/10">
                <X size={18} />
              </button>
            </div>
            <label className="mb-3 block text-[11px] font-bold text-white/45">
              평점 (1~5)
              <select
                value={editRating}
                onChange={(e) => setEditRating(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-2 text-sm text-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n}점
                  </option>
                ))}
              </select>
            </label>
            <label className="mb-4 block text-[11px] font-bold text-white/45">
              리뷰 내용
              <textarea
                value={editComment}
                onChange={(e) => setEditComment(e.target.value)}
                rows={5}
                className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white/70"
              >
                취소
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-600/80 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                저장
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/95 p-6 shadow-2xl">
            <p className="text-lg font-extrabold text-slate-50">리뷰를 삭제할까요?</p>
            <p className="mt-2 text-sm text-slate-400">
              대상 회원 「{confirmDelete.subjectName}」에 대한 리뷰입니다. 삭제 후 평균 평점이 재계산됩니다.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-slate-700"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-500"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <AdminToast
        open={toast.open}
        variant={toast.variant}
        message={toast.message}
        autoHideMs={toast.variant === 'success' ? 1800 : 0}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
