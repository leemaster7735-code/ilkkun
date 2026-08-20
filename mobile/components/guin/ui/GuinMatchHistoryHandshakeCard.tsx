/**
 * 매칭내역 — 구인·4메뉴 매칭 행 (가운데 악수 아이콘, 좌 등록자 / 우 신청자).
 */
import {
  formatCompanyMemberNoForDisplay,
  formatPersonalMemberNoDisplay,
} from './../../../services/guin/guinPlatform';
import React, { memo } from 'react';
import { Handshake, User } from 'lucide-react';
import GuinMatchCountdownStrip from './GuinMatchCountdownStrip';
import GuinMatchAppointmentCountdownLine from './GuinMatchAppointmentCountdownLine';
import GuinMatchReviewPanel from './GuinMatchReviewPanel';
import GuinProgressTimeline from './GuinProgressTimeline';
import { RECRUIT_MATCH_HISTORY_CARD_SHELL } from './guinMatchHistoryCardShell';
import {
  isRecruitMatchPendingStatus,
  isRecruitMatchFullyComplete,
  isRecruitMatchApplicantAcked,
  isRecruitMatchOwnerScheduled,
  resolveRecruitMatchMenuKey,
  resolveRecruitProgressStep,
} from '../../../services/guin/guinMatchProgressStatus';
import { GUIN_STATUS } from '../../../services/guin/guinUiCanonical';
import { isGuinMatchTabEndedRow } from '../../../services/guin/guinMatchEnded';
import '../guinListingStatusSparkle.css';
import {
  isRecruitMatchLostToOther,
  isRecruitMatchQuotaClosed,
  isRecruitMatchHistoryApplicant,
  resolveRecruitOriginListingSnapshot,
} from '../../../services/guin/matchDetail/guinMatchTabFacade';
import { resolveRecruitApplicantPortraitUrl } from '../../../services/guin/guinApplicantPortrait';
import { isGuinMatchReviewWindowOpen } from '../../../services/guin/guinMatchAppointment';
import { isErrandMatchHistoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { registrantMemberNoRaw } from '../../mobile/utils/listingAuthorDisplay';

export interface GuinMatchHistoryHandshakeCardProps {
  matchRow: Record<string, any>;
  originRow?: Record<string, any> | null;
  /** 신청자 화면에서만 「확정」 단계 반짝임 */
  viewer?: { userName?: string; authUserId?: string };
  /** 구인매칭 탭 — 회원번호 숨김 */
  hideMemberNumbers?: boolean;
  onClick?: () => void;
  /** 30분 만료 — 자동 매칭취소 */
  onMatchExpire?: (row: Record<string, unknown>) => void;
}

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function resolveRecruitSideRoles(
  matchRow: Record<string, unknown>,
  originRow: Record<string, unknown> | null | undefined,
): { employerIsCorp: boolean; applicantIsCorp: boolean } {
  if (isErrandMatchHistoryRow(matchRow)) {
    const authorCorp = String((originRow ?? matchRow).authorAccountType || '')
      .toUpperCase()
      .includes('EMPLOY');
    return { employerIsCorp: authorCorp, applicantIsCorp: false };
  }
  const menu = resolveRecruitMatchMenuKey();
  if (menu === '구인') return { employerIsCorp: true, applicantIsCorp: false };
  if (menu === '구직') return { employerIsCorp: false, applicantIsCorp: true };
  const originType = String((originRow ?? matchRow).type || '').trim();
  const authorCorp = String((originRow ?? matchRow as any).authorAccountType || '')
    .toUpperCase()
    .includes('EMPLOY');
  if (originType === 'posting') return { employerIsCorp: authorCorp || true, applicantIsCorp: false };
  if (originType === 'seeker') return { employerIsCorp: false, applicantIsCorp: authorCorp || true };
  return { employerIsCorp: authorCorp, applicantIsCorp: !authorCorp };
}

function memberNoLine(
  isCorp: boolean,
  raw: string | undefined,
  fallbackId?: unknown,
): string {
  const id = pickStr(raw, fallbackId);
  if (!id) return '—';
  return isCorp
    ? formatCompanyMemberNoForDisplay(id)
    : formatPersonalMemberNoDisplay(id);
}

const RepImage: React.FC<{ src?: string; alt: string; tone: 'employer' | 'applicant' }> = ({
  src,
  alt,
  tone,
}) => (
  <div
    className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 bg-gradient-to-b from-slate-800 to-slate-900 shadow-lg ${
      tone === 'employer' ? 'border-amber-400/45' : 'border-cyan-400/35'
    }`}
  >
    {src ? (
      <img
        src={src}
        alt={alt}
        className="block h-full w-full object-cover object-center"
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    ) : (
      <User className="h-[38%] w-[38%] text-white/75" strokeWidth={2} />
    )}
  </div>
);

const GuinMatchHistoryHandshakeCard: React.FC<GuinMatchHistoryHandshakeCardProps> = ({
  matchRow,
  originRow,
  viewer,
  hideMemberNumbers = false,
  onClick,
  onMatchExpire,
}) => {
  const origin = originRow || matchRow;
  const listingSnap = resolveRecruitOriginListingSnapshot(
    matchRow as Record<string, unknown>,
    originRow as Record<string, unknown> | null,
  );
  const errandMh = isErrandMatchHistoryRow(matchRow as Record<string, unknown>);

  const employerName = pickStr(
    (matchRow as any).matchOriginAuthorName,
    origin.name,
    origin.storeName,
    origin.companyName,
    origin.tradeName,
    (origin as any).authorName,
    (origin as any).ownerName,
    (origin as any).writerName,
    (origin as any).createdByName,
    '등록자',
  );
  const employerCategory = errandMh
    ? ERRAND_CATEGORY_CANONICAL
    : pickStr(listingSnap.category);
  const employerImage = pickStr(origin.storeMainPhoto, origin.image, (matchRow as any).storeMainPhoto);

  const applicantName = pickStr(
    matchRow.matchRequesterName,
    matchRow?.matchedPartner?.name,
    '신청자',
  );
  const applicantImage = pickStr(
    resolveRecruitApplicantPortraitUrl(
      matchRow as Record<string, unknown>,
      origin as Record<string, unknown>,
    ),
  );

  const { employerIsCorp, applicantIsCorp } = resolveRecruitSideRoles(
    matchRow as Record<string, unknown>,
    origin as Record<string, unknown>,
  );
  const employerMemberLine = memberNoLine(
    employerIsCorp,
    registrantMemberNoRaw(origin as Record<string, unknown>),
    (origin as any).matchOriginAuthorUserId ?? (origin as any).authorUserId ?? (matchRow as any).matchOriginAuthorUserId,
  );
  const applicantMemberLine = memberNoLine(
    applicantIsCorp,
    pickStr(
      (matchRow as any).matchRequesterMemberNo,
      (matchRow as any).memberNo,
    ),
    (matchRow as any).matchRequesterUserId ?? (matchRow as any)?.matchedPartner?.userId,
  );

  const status = pickStr(matchRow.status);
  const matchEnded = isGuinMatchTabEndedRow(matchRow as Record<string, unknown>);
  const quotaClosed = isRecruitMatchQuotaClosed(matchRow as Record<string, unknown>);
  const lostToOther = isRecruitMatchLostToOther(matchRow as Record<string, unknown>);
  const cardLocked = lostToOther || matchEnded || quotaClosed;
  const applicantAcked = isRecruitMatchApplicantAcked(matchRow as Record<string, unknown>);
  const ownerScheduled = isRecruitMatchOwnerScheduled(matchRow as Record<string, unknown>);
  const statusLabel = (() => {
    if (quotaClosed) return '마감';
    if (matchEnded && !lostToOther && !quotaClosed) return '매칭종료';
    if (lostToOther) return '타매칭완료';
    if (isRecruitMatchFullyComplete(matchRow as Record<string, unknown>)) return '최종확정';
    if (status === GUIN_STATUS.ORIGIN_SCHEDULE || status === '일정협의중') return '일정협의중';
    /** 심부름 MH — 매칭내역에서는 「매칭확정」도 「매칭중」으로 통일 */
    if (errandMh) {
      if (
        status === '매칭확정' ||
        status === '확정대기' ||
        status === GUIN_STATUS.ORIGIN_MATCHING ||
        status === '매칭중' ||
        isRecruitMatchPendingStatus(status)
      ) {
        return GUIN_STATUS.ORIGIN_MATCHING;
      }
      return status || GUIN_STATUS.ORIGIN_MATCHING;
    }
    if (
      status === GUIN_STATUS.ORIGIN_CONFIRMED ||
      status === GUIN_STATUS.GUIN_CONFIRMED ||
      status === '매칭확정'
    ) {
      return '매칭확정';
    }
    /** 구인매칭진행·확정대기·구인중 스냅샷 등 — 매칭내역에서는 「매칭중」으로 통일 */
    if (
      isRecruitMatchPendingStatus(status) ||
      status === GUIN_STATUS.ORIGIN_MATCHING ||
      status === GUIN_STATUS.ORIGIN_GUIN_IDLE ||
      status === GUIN_STATUS.MH_GUIN_PROGRESS ||
      status === GUIN_STATUS.MH_SEEKER_PROGRESS ||
      status === GUIN_STATUS.MH_DAILY_PROGRESS ||
      status === GUIN_STATUS.MH_ALBA_PROGRESS ||
      status === '매칭중'
    ) {
      return GUIN_STATUS.ORIGIN_MATCHING;
    }
    return status || GUIN_STATUS.ORIGIN_MATCHING;
  })();

  const progressStatus = React.useMemo(
    () => resolveRecruitProgressStep(matchRow as Record<string, unknown>),
    [matchRow],
  );

  const progressAllComplete = isRecruitMatchFullyComplete(matchRow as Record<string, unknown>);
  const isApplicant = viewer?.userName
    ? isRecruitMatchHistoryApplicant(matchRow as Record<string, unknown>, { userName: viewer.userName, authUserId: viewer.authUserId })
    : false;
  const isOwnerViewer = viewer?.userName
    ? !isApplicant &&
      String((matchRow as any).matchOriginAuthorUserId || '').trim() &&
      String(viewer.authUserId || '').trim() ===
        String((matchRow as any).matchOriginAuthorUserId || '').trim()
    : false;
  const pulseFinalize =
    isApplicant &&
    ownerScheduled &&
    !applicantAcked &&
    !progressAllComplete &&
    progressStatus === '매칭확정';
  const pulseFinalConfirm =
    isOwnerViewer &&
    applicantAcked &&
    !progressAllComplete &&
    progressStatus === '최종확정';
  const pulseConfirming =
    !progressAllComplete &&
    !ownerScheduled &&
    progressStatus === '확인중';
  const viewerLoginId = String(viewer?.authUserId || '').trim();
  const reviewSubject = isApplicant
    ? {
        loginId: String((matchRow as any).matchOriginAuthorUserId || '').trim(),
        name: employerName,
      }
    : {
        loginId: String((matchRow as any).matchRequesterUserId || '').trim(),
        name: applicantName,
      };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        if (cardLocked) return;
        onClick?.();
      }}
      onKeyDown={(e) => {
        if (cardLocked) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`${RECRUIT_MATCH_HISTORY_CARD_SHELL} relative w-full max-w-none ${
        cardLocked
          ? 'cursor-not-allowed opacity-75'
          : 'cursor-pointer transition-colors hover:border-slate-400/55 active:scale-[0.98]'
      } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60`}
      aria-disabled={cardLocked}
    >
      <div className="absolute top-0 h-1 w-full bg-gradient-to-r from-amber-500 via-teal-400 to-cyan-500" />

      <div className="flex min-h-[9.5rem] flex-col justify-center px-2 py-4 sm:px-3">
        <div className="grid grid-cols-3 items-center gap-x-2 gap-y-2 sm:gap-x-3">
          <div className="flex min-w-0 flex-col items-center justify-center gap-2">
            <RepImage src={employerImage} alt={employerName} tone="employer" />
            <div className="w-full text-center">
              <span className="mb-0.5 block text-[10px] font-bold text-amber-300/95">
                {employerIsCorp ? '기업회원' : '개인회원'}
              </span>
              <span className="line-clamp-2 break-words text-[11px] font-bold leading-snug text-white">
                {employerName}
              </span>
              {!hideMemberNumbers ? (
                <span className="mt-0.5 block font-mono text-[8px] font-bold tabular-nums text-amber-200/80">
                  {employerMemberLine}
                </span>
              ) : null}
              {employerCategory ? (
                <span className="mt-0.5 line-clamp-1 text-[9px] font-bold text-amber-200/90">
                  {employerCategory}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 self-stretch border-x border-white/[0.07] px-1.5 py-1">
            <Handshake
              size={28}
              className="shrink-0 text-emerald-400 drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]"
              strokeWidth={2.2}
            />
            <span
              className={`rounded border px-2 py-0.5 text-center font-bold ${
                progressAllComplete
                  ? 'border-amber-300/80 bg-amber-500/30 px-2.5 py-1 text-[12px] font-black tracking-wide text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.55)]'
                  : matchEnded && !lostToOther
                  ? 'border-slate-500/40 bg-slate-800/80 text-[9px] text-slate-300'
                  : lostToOther
                  ? 'border-rose-500/30 bg-rose-500/10 text-[9px] text-rose-300'
                  : pulseConfirming
                    ? 'recruit-status-confirm-blink border-emerald-400/50 bg-emerald-500/15 text-[9px] text-emerald-200'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-[9px] text-emerald-300'
              }`}
            >
              {pulseConfirming && !matchEnded && !progressAllComplete ? (
                '확인중'
              ) : statusLabel === GUIN_STATUS.ORIGIN_MATCHING || statusLabel === '일정협의중' ? (
                <span className="guin-status-text-sparkle-matching">{statusLabel}</span>
              ) : (
                statusLabel
              )}
            </span>
            {!matchEnded && !progressAllComplete ? (
              <GuinMatchCountdownStrip
                matchRow={matchRow}
                compact
                onExpire={() => onMatchExpire?.(matchRow)}
              />
            ) : null}
            {matchEnded ? (
              <div className="mt-1 w-full rounded-xl border border-slate-600/50 bg-slate-950/80 px-1.5 py-1 text-center">
                <span className="text-[10px] font-bold text-slate-400">
                  {quotaClosed ? '마감' : '매칭종료'}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center gap-2">
            <RepImage src={applicantImage} alt={applicantName} tone="applicant" />
            <div className="w-full text-center">
              <span className="mb-0.5 block text-[10px] font-bold text-cyan-300/95">
                {applicantIsCorp ? '기업회원' : '개인회원'}
              </span>
              <span className="line-clamp-2 break-words text-[11px] font-bold leading-snug text-white">
                {applicantName}
              </span>
              {!hideMemberNumbers ? (
                <span className="mt-0.5 block font-mono text-[8px] font-bold tabular-nums text-cyan-200/80">
                  {applicantMemberLine}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {(progressAllComplete || isRecruitMatchOwnerScheduled(matchRow as Record<string, unknown>)) ? (
          <GuinMatchAppointmentCountdownLine matchRow={matchRow} compact />
        ) : null}

        <div className="mt-3 min-w-0 rounded-xl border border-white/10 bg-slate-900/50 px-2 py-2.5">
          <GuinProgressTimeline
            currentStatus={progressStatus}
            allComplete={progressAllComplete}
            pulseFinalize={pulseFinalize}
            pulseConfirming={pulseConfirming}
            pulseFinalConfirm={pulseFinalConfirm}
            showRoleLegend
          />
        </div>

        {progressAllComplete &&
        viewerLoginId &&
        (isGuinMatchReviewWindowOpen(matchRow as Record<string, unknown>) ||
          (matchRow as any).reviewEligible) ? (
          <div className="mt-2">
            <GuinMatchReviewPanel
              matchRow={matchRow as Record<string, unknown>}
              viewerRole={isApplicant ? 'applicant' : 'owner'}
              viewerLoginId={viewerLoginId}
              subjectLoginId={reviewSubject.loginId}
              subjectDisplayName={reviewSubject.name}
            />
          </div>
        ) : null}
      </div>

      {quotaClosed ? (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/20"
          aria-hidden
        >
          <div className="rotate-[-14deg] rounded-xl border-[3px] border-rose-300/90 bg-rose-950/40 px-7 py-3 shadow-[0_0_28px_rgba(244,63,94,0.35),inset_0_0_12px_rgba(244,63,94,0.12)]">
            <span className="text-[22px] font-black tracking-[0.2em] text-rose-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              마감
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default memo(GuinMatchHistoryHandshakeCard);
