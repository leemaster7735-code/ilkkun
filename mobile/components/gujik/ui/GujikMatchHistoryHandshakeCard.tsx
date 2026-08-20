/**
 * 매칭내역 — 구인·4메뉴 매칭 행 (가운데 악수 아이콘, 좌 등록자 / 우 신청자).
 */
import {
  formatCompanyMemberNoForDisplay,
  formatPersonalMemberNoDisplay,
} from './../../../services/gujik/gujikPlatform';
import React, { memo } from 'react';
import { Handshake, User } from 'lucide-react';
import GujikMatchCountdownStrip from './GujikMatchCountdownStrip';
import GujikProgressTimeline from './GujikProgressTimeline';
import { RECRUIT_MATCH_HISTORY_CARD_SHELL } from './gujikMatchHistoryCardShell';
import {
  isRecruitMatchPendingStatus,
  isRecruitMatchFullyComplete,
  isRecruitMatchOwnerAcked,
  resolveRecruitMatchMenuKey,
  resolveRecruitProgressStep,
  showRecruitMatchFinalizeStamp,
  resolveRecruitFinalizeStampLabel,
} from '../../../services/gujik/gujikMatchProgressStatus';
import { SEEKER_STATUS } from '../../../services/gujik/gujikUiCanonical';
import {
  isRecruitMatchLostToOther,
  isRecruitMatchHistoryApplicant,
  resolveRecruitApplicantPortraitUrl,
} from '../../../services/gujik/gujikMatchHelpers';
import { isErrandMatchHistoryRow, ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { registrantMemberNoRaw } from '../../mobile/utils/listingAuthorDisplay';

export interface GujikMatchHistoryHandshakeCardProps {
  matchRow: Record<string, any>;
  originRow?: Record<string, any> | null;
  /** 신청자 화면에서만 「확정」 단계 반짝임 */
  viewer?: { userName?: string; authUserId?: string };
  onClick?: () => void;
  /** 30분 만료 — 자동 매칭취소 */
  onMatchExpire?: () => void;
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
  if (menu === '구직') return { employerIsCorp: true, applicantIsCorp: false };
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

const GujikMatchHistoryHandshakeCard: React.FC<GujikMatchHistoryHandshakeCardProps> = ({
  matchRow,
  originRow,
  viewer,
  onClick,
  onMatchExpire,
}) => {
  const origin = originRow || matchRow;
  const errandMh = isErrandMatchHistoryRow(matchRow as Record<string, unknown>);

  const employerName = pickStr(
    (matchRow as any).matchOriginAuthorName,
    origin.name,
    '등록자',
  );
  const employerCategory = errandMh
    ? ERRAND_CATEGORY_CANONICAL
    : pickStr(origin.category);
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
  const lostToOther = isRecruitMatchLostToOther(matchRow as Record<string, unknown>);
  const ownerAcked = isRecruitMatchOwnerAcked(matchRow as Record<string, unknown>);
  const statusLabel = (() => {
    if (lostToOther) return '타매칭완료';
    if (isRecruitMatchFullyComplete(matchRow as Record<string, unknown>)) return '매칭완료';
    if (status === SEEKER_STATUS.ORIGIN_SCHEDULE || status === '일정협의중') return '일정협의중';
    /** 심부름 MH — 매칭내역에서는 「매칭확정」도 「매칭중」으로 통일 */
    if (errandMh) {
      if (
        status === '매칭확정' ||
        status === '확정대기' ||
        status === SEEKER_STATUS.ORIGIN_MATCHING ||
        status === '매칭중' ||
        isRecruitMatchPendingStatus(status)
      ) {
        return SEEKER_STATUS.ORIGIN_MATCHING;
      }
      return status || SEEKER_STATUS.ORIGIN_MATCHING;
    }
    if (
      status === SEEKER_STATUS.ORIGIN_CONFIRMED ||
      status === SEEKER_STATUS.GUIN_CONFIRMED ||
      status === '매칭확정'
    ) {
      return '매칭확정';
    }
    /** 구인매칭진행·확정대기·구직중 스냅샷 등 — 매칭내역에서는 「매칭중」으로 통일 */
    if (
      isRecruitMatchPendingStatus(status) ||
      status === SEEKER_STATUS.ORIGIN_MATCHING ||
      status === SEEKER_STATUS.ORIGIN_GUIN_IDLE ||
      status === SEEKER_STATUS.MH_GUIN_PROGRESS ||
      status === SEEKER_STATUS.MH_SEEKER_PROGRESS ||
      status === SEEKER_STATUS.MH_DAILY_PROGRESS ||
      status === SEEKER_STATUS.MH_ALBA_PROGRESS ||
      status === '매칭중'
    ) {
      return SEEKER_STATUS.ORIGIN_MATCHING;
    }
    return status || SEEKER_STATUS.ORIGIN_MATCHING;
  })();

  const progressStatus = React.useMemo(
    () => resolveRecruitProgressStep(matchRow as Record<string, unknown>),
    [matchRow],
  );

  const progressAllComplete = isRecruitMatchFullyComplete(matchRow as Record<string, unknown>);
  const showFinalizeStamp = showRecruitMatchFinalizeStamp(matchRow as Record<string, unknown>);
  const isApplicant = viewer?.userName
    ? isRecruitMatchHistoryApplicant(matchRow as Record<string, unknown>, { userName: viewer.userName, authUserId: viewer.authUserId })
    : false;
  const pulseFinalize =
    ownerAcked && !progressAllComplete && progressStatus === '매칭확정';
  const pulseConfirming =
    !progressAllComplete && progressStatus === '확인중' && !ownerAcked;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        if (lostToOther) return;
        onClick?.();
      }}
      onKeyDown={(e) => {
        if (lostToOther) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`${RECRUIT_MATCH_HISTORY_CARD_SHELL} relative ${
        lostToOther
          ? 'cursor-not-allowed opacity-75'
          : 'cursor-pointer transition-colors hover:border-slate-400/55 active:scale-[0.98]'
      } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60`}
      aria-disabled={lostToOther}
    >
      <div className="absolute top-0 h-1 w-full bg-gradient-to-r from-amber-500 via-teal-400 to-cyan-500" />

      <div className="flex min-h-[9.5rem] flex-col justify-center px-3 py-4 sm:px-4">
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
              <span className="mt-0.5 block font-mono text-[8px] font-bold tabular-nums text-amber-200/80">
                {employerMemberLine}
              </span>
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
              className={`rounded border px-2 py-0.5 text-center text-[9px] font-bold ${
                lostToOther
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : pulseConfirming
                    ? 'recruit-status-confirm-blink border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {pulseConfirming ? (
                '확인중'
              ) : statusLabel === '매칭중' || statusLabel === '일정협의중' ? (
                <span className="listing-status-text-matching">{statusLabel}</span>
              ) : (
                statusLabel
              )}
            </span>
            <GujikMatchCountdownStrip
              matchRow={matchRow}
              compact
              onExpire={onMatchExpire}
            />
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
              <span className="mt-0.5 block font-mono text-[8px] font-bold tabular-nums text-cyan-200/80">
                {applicantMemberLine}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 min-w-0 rounded-lg border border-white/10 bg-slate-900/50 px-2 py-2.5">
          <GujikProgressTimeline
            currentStatus={progressStatus}
            allComplete={progressAllComplete}
            pulseFinalize={pulseFinalize}
            pulseConfirming={pulseConfirming}
            showRoleLegend
          />
        </div>
      </div>

      {showFinalizeStamp ? (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/15"
          aria-hidden
        >
          <div className="rotate-[-14deg] rounded-xl border-[3px] border-white/90 bg-white/[0.08] px-7 py-3 shadow-[0_0_28px_rgba(255,255,255,0.35),inset_0_0_12px_rgba(255,255,255,0.12)]">
            <span className="text-[22px] font-black tracking-[0.2em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {resolveRecruitFinalizeStampLabel(
                matchRow as Record<string, unknown>,
                String((matchRow as any).matchSourcePage || '').trim() || undefined,
              )}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default memo(GujikMatchHistoryHandshakeCard);
