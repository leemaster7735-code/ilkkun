import React from 'react';
import { Award, Clock, CreditCard, Users } from 'lucide-react';
import {
  formatRecruitHeadcountLabel,
  recruitHeadcountBadgeActive,
} from '../../../services/gujik/gujikMatchHelpers';
import {
  LISTING_CHIP_TEXT,
  listingChipActiveInsurance,
  listingChipActiveSeverance,
  listingChipInactive,
  listingMetaGroupShell,
} from '../../mobile/common/listingMetaChipUi';
import GujikListingUrgentChip from './GujikListingUrgentChip';
import { shouldShowHeadcountChipOnListingCard } from '../../../services/gujik/gujikFourMenuBusinessRules';

function getNationalityStyles(nat: string) {
  switch (nat) {
    case '국적무':
      return 'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-violet-400/50 bg-violet-500/22 px-2 py-0.5 text-violet-100';
    case '내국인':
      return 'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-cyan-400/50 bg-cyan-500/22 px-2 py-0.5 text-cyan-100';
    case '외국인':
      return 'inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/22 px-2 py-0.5 text-amber-100';
    default:
      return `${listingChipInactive} ${LISTING_CHIP_TEXT}`;
  }
}

export type GujikListingBenefitsRowProps = {
  item: Record<string, unknown>;
  pageTitle: string;
  userName: string;
  compact?: boolean;
  showUrgent?: boolean;
  headcountChipClassName?: string;
  headcountDotClassName?: string;
  showRemainingDays?: boolean;
  remainingDays?: number;
  /** 상세 — 모집인원·복리 칩을 풀폭 컨테이너로 */
  fullWidth?: boolean;
};

const GujikListingBenefitsRow: React.FC<GujikListingBenefitsRowProps> = ({
  item,
  pageTitle,
  userName,
  compact = false,
  showUrgent = false,
  headcountChipClassName,
  headcountDotClassName,
  showRemainingDays,
  remainingDays,
  fullWidth = false,
}) => {
  const gap = compact ? 'gap-1' : 'gap-1.5';
  const isSeeker = String(item.type || '') === 'seeker';
  const isPosting = String(item.type || '') === 'posting';
  const isDailyWageMode = pageTitle === '일당';
  const isRecruitMode = pageTitle === '구직';
  const isComplexViewMode = pageTitle === '일당' || pageTitle === '아르바이트';
  const insuranceOn = !!(item as { insurance?: boolean }).insurance;
  const severanceOn = !!(item as { severance?: boolean }).severance;
  const nationality = String((item as { nationality?: string }).nationality || '').trim();

  const headcountActive =
    headcountChipClassName != null
      ? headcountChipClassName.includes('bg-') && !headcountChipClassName.includes('white/20')
      : isSeeker
        ? Number((item as { recruitCurrent?: number }).recruitCurrent || 0) > 0 ||
          (isComplexViewMode && isPosting)
        : isRecruitMode || (isComplexViewMode && isPosting)
          ? recruitHeadcountBadgeActive(item)
          : Number((item as { recruitCurrent?: number }).recruitCurrent || 0) > 0 ||
            (isComplexViewMode && isPosting);

  const headcountLabel =
    isRecruitMode || (isComplexViewMode && isPosting)
      ? formatRecruitHeadcountLabel(item, { postingListStyle: true })
      : formatRecruitHeadcountLabel(item);

  const shellClass = fullWidth
    ? 'mb-2 w-full min-w-0 rounded-xl border border-white/15 bg-black/30 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
    : listingMetaGroupShell;

  return (
    <div className={shellClass}>
      <div className={`flex flex-wrap items-center ${gap}`}>
        {(isPosting || isSeeker) ? (
          <>
            <span
              className={`${LISTING_CHIP_TEXT} ${insuranceOn ? listingChipActiveInsurance : listingChipInactive}`}
            >
              4대보험
            </span>
            <span
              className={`${LISTING_CHIP_TEXT} ${severanceOn ? listingChipActiveSeverance : listingChipInactive}`}
            >
              퇴직금
            </span>
          </>
        ) : null}

        {shouldShowHeadcountChipOnListingCard(item) ? (
          <span
            className={
              headcountChipClassName
                ? `${headcountChipClassName} ${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] items-center gap-1`
                : `${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] items-center gap-1 ${
                    headcountActive ? listingChipActiveInsurance : listingChipInactive
                  }`
            }
          >
            {headcountDotClassName ? (
              <span className={headcountDotClassName} aria-hidden />
            ) : (
              <Users size={9} className="shrink-0 opacity-90" aria-hidden />
            )}
            {headcountLabel}
          </span>
        ) : null}

        {isSeeker && (item as { hasLicense?: boolean }).hasLicense ? (
          <span
            className={`${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-emerald-200`}
          >
            <CreditCard size={9} aria-hidden /> 면허증
          </span>
        ) : null}
        {isSeeker && (item as { hasCert?: boolean }).hasCert ? (
          <span
            className={`${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-blue-400/45 bg-blue-500/20 px-2 py-0.5 text-blue-200`}
          >
            <Award size={9} aria-hidden /> 자격증
          </span>
        ) : null}

        {nationality ? (
          <span className={`${getNationalityStyles(nationality)} ${LISTING_CHIP_TEXT}`}>{nationality}</span>
        ) : null}

        {showUrgent && isPosting && !!(item as { isUrgent?: boolean }).isUrgent ? (
          <GujikListingUrgentChip />
        ) : null}

        {showRemainingDays && item.name === userName && remainingDays != null ? (
          <span
            className={`inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-rose-200 ${LISTING_CHIP_TEXT}`}
          >
            <Clock size={9} aria-hidden />
            잔여 {remainingDays}일
          </span>
        ) : null}

        {isSeeker && Number((item as { recruitTotal?: number }).recruitTotal || 0) > 0 ? (
          <span
            className={`inline-flex min-h-[1.625rem] items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-white/80 ${LISTING_CHIP_TEXT}`}
          >
            <Users size={9} aria-hidden />
            잔여{' '}
            {Math.max(
              0,
              Number((item as { recruitTotal?: number }).recruitTotal || 0) -
                Number((item as { recruitCurrent?: number }).recruitCurrent || 0),
            )}
            명
          </span>
        ) : null}
      </div>
    </div>
  );
};

export default React.memo(GujikListingBenefitsRow);
