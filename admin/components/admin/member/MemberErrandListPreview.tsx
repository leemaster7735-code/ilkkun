import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HandHelping, Loader2, MapPin, RefreshCw, Hash, Smartphone } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import {
  fetchErrandMonitorAdmin,
  isMonitorPostingsAdminApiEnabled,
} from '../../../services/admin/monitorPostingsAdminApi';
import {
  errandAuthorLoginId,
  errandAuthorMemberNo,
  errandCompletionTimestampMs,
  errandDepartureLine,
  errandDestinationLine,
  errandOfferDigits,
  errandTitleLine,
  formatWonFromDigits,
  isErrandMatchHistoryRow,
} from '../../../utils/errandAdmin';
import { memberNoBadgeForUser } from '../utils/memberSignupAdminDisplay';
import { formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

interface MemberErrandListPreviewProps {
  user: UserRegistrationData;
}

/**
 * 「전체회원관리 → 회원정보」 상세 안의 **모바일 심부름 리스트 페이지 미리보기**.
 *
 * - 데이터 소스: 관리자 전용 `GET /api/admin/realtime-monitoring/errand` (모바일 `jobs` 와 동일 원본)
 * - 필터: `userId / authorUserId / authorLoginId / loginId / createdBy` 중 하나가 회원 loginId 와 일치하는 원글
 * - 정렬: `errandCompletionTimestampMs` — `errandCompletedAt`(신규)·`errandFullyCompletedAt`·`matchedAt` 순으로 완료 시각 추정
 * - 회원번호 표시: 모바일 `ErrandListingCard` 와 동일하게 **개인회원 → `IL-XXXXXXXX`**,
 *   **기업회원 → `UN-XXXXXXXXXX`** 로 포맷. 서버가 join 한 `authorMemberNo` 가 있으면 그 값을, 없으면
 *   현재 회원 상세의 `memberNo` 를 그대로 사용해 즉시 노출합니다.
 */
const MemberErrandListPreview: React.FC<MemberErrandListPreviewProps> = ({ user }) => {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apiOk = isMonitorPostingsAdminApiEnabled();
  const memberBadge = memberNoBadgeForUser(user);
  const wantLoginId = String(user.id || '').trim().toLowerCase();
  const accentBorder = memberBadge.isWorker ? 'border-cyan-500/30' : 'border-violet-500/30';
  const accentBg = memberBadge.isWorker ? 'bg-cyan-950/20' : 'bg-violet-950/15';
  const accentText = memberBadge.isWorker ? 'text-cyan-200' : 'text-violet-200';
  const accentChip = memberBadge.isWorker
    ? 'border-cyan-500/35 bg-cyan-500/15 text-cyan-100'
    : 'border-violet-500/35 bg-violet-500/15 text-violet-100';

  const load = useCallback(async () => {
    if (!apiOk || !wantLoginId) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { postings, seekers } = await fetchErrandMonitorAdmin();
      const all = [...postings, ...seekers];
      const mine = all.filter((row) => {
        if (isErrandMatchHistoryRow(row)) return false;
        return errandAuthorLoginId(row).toLowerCase() === wantLoginId;
      });
      setRows(mine);
    } catch (e) {
      setError(e instanceof Error ? e.message : `${ERRAND_CATEGORY_CANONICAL} 데이터를 불러오지 못했습니다.`);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [apiOk, wantLoginId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    return [...rows].sort((a, b) => errandCompletionTimestampMs(b) - errandCompletionTimestampMs(a));
  }, [rows]);

  return (
    <section className={`mt-6 rounded-2xl border ${accentBorder} ${accentBg} p-4`}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h4 className={`flex items-center gap-2 text-sm font-bold ${accentText}`}>
            <Smartphone size={16} />
            모바일 {ERRAND_CATEGORY_CANONICAL} 리스트 페이지 — 이 회원의 등록 글
          </h4>
          <p className="mt-1 text-[11px] leading-relaxed text-white/55">
            모바일 앱 「{ERRAND_CATEGORY_CANONICAL}」 탭에 노출되는 작성자 회원번호가{' '}
            <span className={`font-mono ${memberBadge.isWorker ? 'text-cyan-200' : 'text-violet-200'}`}>
              {memberBadge.label} {memberBadge.value}
            </span>{' '}
            로 표시되는지 확인할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || !apiOk}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/85 hover:bg-white/10 disabled:opacity-40"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          새로고침
        </button>
      </header>

      {!apiOk ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
          관리자 API(`VITE_ADMIN_API_BASE_URL`)가 설정되지 않아 미리보기를 표시할 수 없습니다.
        </p>
      ) : error ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-100">
          {error}
        </p>
      ) : sorted.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11px] text-white/55">
          {loading ? '불러오는 중입니다…' : `이 회원이 등록한 ${ERRAND_CATEGORY_CANONICAL} 원글이 없습니다.`}
        </p>
      ) : (
        <ul className="space-y-2">
          {sorted.map((row) => {
            const id = String((row as { id?: unknown }).id ?? '');
            const title = errandTitleLine(row);
            const dep = errandDepartureLine(row) || '—';
            const dest = errandDestinationLine(row) || '—';
            const digits = errandOfferDigits(row);
            const amount = digits ? formatWonFromDigits(digits) : '—';
            const ts = errandCompletionTimestampMs(row);
            const whenLine = ts ? formatKoreanDetailedDateTime(new Date(ts).toISOString()) : '';
            const status = String((row as { status?: unknown }).status ?? '').trim() || '—';
            const fromApi = errandAuthorMemberNo(row);
            // 서버 join 결과가 비어 있으면 현재 회원 상세 화면의 memberNo 를 그대로 사용해 즉시 미리보기
            const memberNoForDisplay = fromApi || user.memberNo || '';
            const previewBadge = memberBadge.isWorker
              ? memberNoForDisplay
                ? `IL-${(memberNoForDisplay.replace(/\D/g, '') || '00000000').padStart(8, '0').slice(-8)}`
                : 'IL-00000000'
              : memberNoForDisplay
                ? `UN-${(memberNoForDisplay.replace(/\D/g, '') || '0000000000').padStart(10, '0').slice(-10)}`
                : 'UN-0000000000';

            return (
              <li
                key={id}
                className="rounded-xl border border-white/10 bg-slate-950/55 p-3 shadow-md"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold ${accentChip}`}>
                    <Hash size={11} /> {memberBadge.label}{' '}
                    <span className="font-mono tabular-nums">{previewBadge}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-100">
                    <HandHelping size={11} /> {ERRAND_CATEGORY_CANONICAL}
                  </span>
                  <span className="text-[11px] font-semibold text-white/80">{status}</span>
                </div>
                <p className="mt-1.5 truncate text-[13px] font-bold text-white">{title}</p>
                <div className="mt-1 grid grid-cols-1 gap-1 text-[11px] text-white/70 sm:grid-cols-2">
                  <p className="flex items-start gap-1 leading-snug">
                    <MapPin size={11} className="mt-0.5 shrink-0 text-cyan-300/80" />
                    <span className="break-words"><span className="text-cyan-200/80">출발</span> {dep}</span>
                  </p>
                  <p className="flex items-start gap-1 leading-snug">
                    <MapPin size={11} className="mt-0.5 shrink-0 text-amber-300/80" />
                    <span className="break-words"><span className="text-amber-200/80">도착</span> {dest}</span>
                  </p>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-white/40">
                    {whenLine ? `갱신 ${whenLine}` : '시간 정보 없음'}
                    {fromApi ? '' : ' · 서버 join 전(저장된 회원번호 즉시 노출)'}
                  </span>
                  <span className="text-[12px] font-bold tabular-nums text-amber-200">{amount}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default MemberErrandListPreview;
