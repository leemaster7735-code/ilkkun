/**
 * 심부름매칭 탭 — 구직매칭 악수 카드와 동일 레이아웃(등록자 / 악수 / 신청자 + 진행상황)
 */
import React, { memo } from 'react';
import { Handshake, User } from 'lucide-react';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { registrantMemberNoRaw } from '../../utils/listingAuthorDisplay';
import {
  formatPersonalMemberNoDisplay,
  formatCompanyMemberNoForDisplay,
} from '../../../../services/errand/errandPlatform';
import { isEnterpriseErrandListing, getErrandRegistrantDisplayName } from '../../../../services/errand/errandListingDisplay';
import {
  isErrandMatchFullyComplete,
  resolveErrandMatchProgressStep,
} from '../../../../services/errand/errandMatchProgressStatus';
import { isErrandMatchHistoryApplicant } from '../../../../services/errand/errandMatchHelpers';
import { ERRAND_MATCH_HISTORY_CARD_SHELL } from '../theme/errandPageTheme';
import ErrandMatchCountdownStrip from './ErrandMatchCountdownStrip';
import ErrandProgressTimeline from './ErrandProgressTimeline';

export type ErrandMatchHistoryHandshakeCardProps = {
  matchRow: Record<string, unknown>;
  originRow?: Record<string, unknown> | null;
  viewer?: { userName?: string; authUserId?: string };
  onClick?: () => void;
  onMatchExpire?: () => void;
};

function pickStr(...candidates: unknown[]): string {
  for (const v of candidates) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function memberNoLine(isCorp: boolean, raw: string | undefined, fallbackId?: unknown): string {
  const id = pickStr(raw, fallbackId);
  if (!id) return '—';
  return isCorp ? formatCompanyMemberNoForDisplay(id) : formatPersonalMemberNoDisplay(id);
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

function errandStatusLabel(row: Record<string, unknown>): string {
  const st = resolveErrandMatchProgressStep(row);
  if (st === '매칭완료') return '매칭완료';
  if (st === '매칭확정') return '매칭확정';
  if (st === '일정협의중') return '일정협의중';
  if (st === '매칭실패') return '매칭실패';
  return '매칭중';
}

const ErrandMatchHistoryHandshakeCard: React.FC<ErrandMatchHistoryHandshakeCardProps> = ({
  matchRow,
  originRow,
  viewer,
  onClick,
  onMatchExpire,
}) => {
  const origin = originRow || matchRow;
  const employerIsCorp =
    isEnterpriseErrandListing(originRow) || isEnterpriseErrandListing(matchRow);

  const employerName = pickStr(
    getErrandRegistrantDisplayName(originRow || matchRow),
    (matchRow as { matchOriginAuthorName?: string }).matchOriginAuthorName,
    (origin as { name?: string }).name,
    '등록자',
  );
  const employerImage = pickStr(
    (origin as { storeMainPhoto?: string }).storeMainPhoto,
    (origin as { image?: string }).image,
  );

  const applicantName = pickStr(
    (matchRow as { matchRequesterName?: string }).matchRequesterName,
    (matchRow as { matchedPartner?: { name?: string } }).matchedPartner?.name,
    '신청자',
  );
  const applicantImage = pickStr(
    (matchRow as { matchRequesterPhoto?: string }).matchRequesterPhoto,
    (matchRow as { applicantPhoto?: string }).applicantPhoto,
  );

  const employerMemberLine = memberNoLine(
    employerIsCorp,
    pickStr(
      (matchRow as { matchOriginAuthorMemberNo?: string }).matchOriginAuthorMemberNo,
      registrantMemberNoRaw(origin as Record<string, unknown>),
    ),
    (matchRow as { matchOriginAuthorUserId?: string }).matchOriginAuthorUserId ??
      (origin as { authorUserId?: string }).authorUserId,
  );
  const applicantMemberLine = memberNoLine(
    false,
    pickStr(
      (matchRow as { matchRequesterMemberNo?: string }).matchRequesterMemberNo,
      (matchRow as { memberNo?: string }).memberNo,
    ),
    (matchRow as { matchRequesterUserId?: string }).matchRequesterUserId,
  );

  const progressStatus = resolveErrandMatchProgressStep(matchRow);
  const progressAllComplete = isErrandMatchFullyComplete(matchRow);
  const statusLabel = errandStatusLabel(matchRow);
  const isApplicant = viewer?.userName
    ? isErrandMatchHistoryApplicant(matchRow, {
        userName: viewer.userName,
        authUserId: viewer.authUserId,
      })
    : false;
  const pulseFinalize =
    isApplicant && !progressAllComplete && progressStatus === '매칭확정';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`${ERRAND_MATCH_HISTORY_CARD_SHELL} relative cursor-pointer transition-colors hover:border-amber-400/45 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60`}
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
              <span className="mt-0.5 line-clamp-1 text-[9px] font-bold text-amber-200/90">
                {ERRAND_CATEGORY_CANONICAL}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 self-stretch border-x border-white/[0.07] px-1.5 py-1">
            <Handshake
              size={28}
              className="shrink-0 text-emerald-400 drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]"
              strokeWidth={2.2}
            />
            <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-center text-[9px] font-bold text-emerald-300">
              {statusLabel === '매칭중' || statusLabel === '일정협의중' ? (
                <span className="listing-status-text-matching">{statusLabel}</span>
              ) : statusLabel === '대기중' ? (
                <span className="listing-status-text-waiting">{statusLabel}</span>
              ) : (
                statusLabel
              )}
            </span>
            <ErrandMatchCountdownStrip matchRow={matchRow} compact onExpire={onMatchExpire} />
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center gap-2">
            <RepImage src={applicantImage} alt={applicantName} tone="applicant" />
            <div className="w-full text-center">
              <span className="mb-0.5 block text-[10px] font-bold text-cyan-300/95">개인회원</span>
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
          <ErrandProgressTimeline
            currentStatus={progressStatus}
            allComplete={progressAllComplete}
            pulseFinalize={pulseFinalize}
            showRoleLegend
          />
        </div>
      </div>

      {progressAllComplete ? (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/15"
          aria-hidden
        >
          <div className="rotate-[-14deg] rounded-xl border-[3px] border-white/90 bg-white/[0.08] px-7 py-3 shadow-[0_0_28px_rgba(255,255,255,0.35),inset_0_0_12px_rgba(255,255,255,0.12)]">
            <span className="text-[22px] font-black tracking-[0.2em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              매칭완료
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default memo(ErrandMatchHistoryHandshakeCard);
