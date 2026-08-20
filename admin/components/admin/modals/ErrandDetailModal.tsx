import React, { useMemo } from 'react';
import { HandHelping, Phone, MapPin } from 'lucide-react';
import {
  applicantNameFromMh,
  errandApplyCountFromOrigin,
  errandCompletionDayKeyKst,
  errandCompletionTimestampMs,
  errandDepartureLine,
  errandDestinationLine,
  errandOfferDigits,
  errandOutcomeLabel,
  errandPosterName,
  errandTitleLine,
  formatWonFromDigits,
} from '../../../utils/errandAdmin';
import { errandMhToMockUser, errandOriginToMockUser } from '../../../utils/errandDetailMockUser';
import { formatKoreanDetailedDateTime } from '../utils/adminFormatters';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  LiveMatchSignupMirrorColumn,
  type SignupMirrorAccent,
  getLiveMatchDisplayRating,
} from '../member/milLiveMatchSignupMirror';
import {
  HeaderRatingPill,
  LiveMatchDetailColumn,
  LiveMatchDetailIntro,
  LiveMatchDetailShell,
} from './liveMatchDetailShared';
import type { AdminGrade } from '../../../types';

export type ErrandDetailContext = 'live' | 'completed';

export interface ErrandDetailModalProps {
  origin: Record<string, unknown> | null;
  applicants: Record<string, unknown>[];
  onClose: () => void;
  context: ErrandDetailContext;
  nowMs: number;
  adminGrade?: AdminGrade | null;
  onDelete?: (id: string) => void | Promise<void>;
  onSave?: (id: string, patch: Record<string, unknown>) => void | Promise<void>;
}

function pickPrimaryApplicant(applicants: Record<string, unknown>[]): Record<string, unknown> | null {
  if (!applicants.length) return null;
  const matched = applicants.find((m) => {
    const st = String(m.status || '').trim();
    return st.includes('매칭') || st.includes('확정') || st.includes('완료');
  });
  return matched ?? applicants[0];
}

const ErrandDetailModal: React.FC<ErrandDetailModalProps> = ({
  origin,
  applicants,
  onClose,
  context,
  nowMs: _nowMs,
  adminGrade = null,
  onDelete,
  onSave,
}) => {
  const registrantUser = useMemo(() => (origin ? errandOriginToMockUser(origin) : null), [origin]);
  const primaryApplicant = useMemo(() => pickPrimaryApplicant(applicants), [applicants]);
  const applicantUser = useMemo(
    () => (primaryApplicant ? errandMhToMockUser(primaryApplicant) : null),
    [primaryApplicant],
  );

  if (!origin || !registrantUser) return null;

  const title = errandTitleLine(origin);
  const poster = errandPosterName(origin);
  const dep = errandDepartureLine(origin);
  const dest = errandDestinationLine(origin);
  const baseDigits = errandOfferDigits(origin);
  const applyN = errandApplyCountFromOrigin(origin);
  const st = String(origin.status || '').trim();
  const oid = String(origin.id ?? '').trim();
  const ts = errandCompletionTimestampMs(origin);
  const whenLine = ts ? formatKoreanDetailedDateTime(new Date(ts).toISOString()) : '—';
  const dayKst = errandCompletionDayKeyKst(origin);

  const headerSubtitle = [poster, title].filter(Boolean).join(' · ');
  const metaParts = [
    `상태 ${st || '—'}`,
    `신청 ${applyN}명`,
    baseDigits ? formatWonFromDigits(baseDigits) : null,
    context === 'completed' && dayKst ? `완료일 ${dayKst}` : null,
    context === 'completed' && ts ? whenLine : null,
  ].filter(Boolean);

  const registrantAccent: SignupMirrorAccent = registrantUser.role === 'Employer' ? 'amber' : 'cyan';
  const applicantAccent: SignupMirrorAccent = applicantUser?.role === 'Employer' ? 'amber' : 'cyan';
  const regRating = getLiveMatchDisplayRating(registrantUser);
  const appRating = applicantUser ? getLiveMatchDisplayRating(applicantUser) : null;
  const applicantName = primaryApplicant ? applicantNameFromMh(primaryApplicant) : '';

  const modalTitle =
    context === 'live'
      ? `${ERRAND_CATEGORY_CANONICAL} · 진행 상세`
      : `${ERRAND_CATEGORY_CANONICAL} · 완료 상세`;

  const editFields = [
    { label: '제목', key: 'errandTitle', value: title },
    { label: '상태', key: 'status', value: st },
    { label: '의뢰인 표시명', key: 'name', value: poster === '—' ? '' : poster },
  ];

  return (
    <LiveMatchDetailShell
      titleId="errand-admin-detail-title"
      title={modalTitle}
      subtitle={headerSubtitle}
      metaLine={metaParts.join(' · ')}
      icon={HandHelping}
      iconClassName="border-amber-400/30 bg-amber-500/15 text-amber-100"
      onClose={onClose}
      adminGrade={adminGrade}
      recordId={oid}
      onDelete={onDelete}
      onSave={onSave}
      editFields={editFields}
    >
      <LiveMatchDetailColumn
        accentClass="text-cyan-200/90"
        gradientClass="bg-gradient-to-r from-cyan-900/40 to-transparent"
        label="의뢰 등록자"
        description="심부름 원글 · 등록 회원"
        ratingPill={<HeaderRatingPill label="등록자 평점" value={regRating} />}
        intro={
          <LiveMatchDetailIntro>
            <div className="space-y-1.5">
              {dep ? (
                <p className="inline-flex items-start gap-1.5">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-amber-300/85" />
                  <span>
                    <span className="font-semibold text-white/70">출발</span> {dep}
                  </span>
                </p>
              ) : null}
              {dest ? (
                <p className="inline-flex items-start gap-1.5">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-emerald-300/85" />
                  <span>
                    <span className="font-semibold text-white/70">도착</span> {dest}
                  </span>
                </p>
              ) : null}
              {context === 'completed' ? (
                <p className="font-semibold text-emerald-200/90">{errandOutcomeLabel(origin)}</p>
              ) : null}
              <p className="text-white/45">ID: {oid}</p>
            </div>
          </LiveMatchDetailIntro>
        }
      >
        <LiveMatchSignupMirrorColumn
          user={registrantUser}
          accent={registrantAccent}
          columnTitle="등록자"
          columnSubtitle="심부름 의뢰 · 등록 회원"
          variant="modal"
        />
      </LiveMatchDetailColumn>

      <LiveMatchDetailColumn
        accentClass="text-violet-200/90"
        gradientClass="bg-gradient-to-r from-violet-900/40 to-transparent"
        label="지원자 상세"
        description={
          applicants.length > 0
            ? `선택 지원자 · 전체 ${applicants.length}명`
            : '지원자 · 매칭 요청 회원'
        }
        ratingPill={
          applicantUser ? (
            <HeaderRatingPill label="지원자 평점" value={appRating!} />
          ) : (
            <span className="rounded-lg border border-dashed border-white/20 bg-white/[0.06] px-3 py-2 text-[11px] font-bold text-white/45">
              지원자 평점 · 대기 중
            </span>
          )
        }
        intro={
          <LiveMatchDetailIntro>
            {applicantName
              ? `목록에서 대표로 표시된 지원자(${applicantName})입니다. 전체 ${applicants.length}명 중 상세 회원 카드로 확인합니다.`
              : '지원자가 있으면 등록자와 동일한 카드·섹션 구조로 표시됩니다.'}
          </LiveMatchDetailIntro>
        }
      >
        {applicantUser ? (
          <LiveMatchSignupMirrorColumn
            user={applicantUser}
            accent={applicantAccent}
            columnTitle="지원자"
            columnSubtitle={applicantName || '매칭 신청 회원'}
            variant="modal"
          />
        ) : (
          <div className="flex min-h-[min(36vh,260px)] flex-col items-center justify-center gap-3 py-10 text-center">
            <Phone className="text-white/25" size={40} strokeWidth={1.25} />
            <p className="lmd-empty-title font-bold text-white/45">아직 지원자가 없습니다.</p>
            <p className="lmd-empty-desc max-w-md px-2 leading-relaxed text-white/35">
              모바일에서 지원이 들어오면 이 영역에 지원자 정보가 표시됩니다.
            </p>
          </div>
        )}
      </LiveMatchDetailColumn>
    </LiveMatchDetailShell>
  );
};

export default ErrandDetailModal;
