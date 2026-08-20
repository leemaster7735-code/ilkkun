import React from 'react';
import { Award, Clock, CreditCard, Users } from 'lucide-react';
import {
  formatRecruitHeadcountLabel,
  formatRecruitHeadcountParts,
  recruitHeadcountBadgeActive,
  recruitHeadcountLabelPrefix,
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
import { isInterviewHireAfterListing } from './GujikListingCommuteDisplay';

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

export type RecruitListingMetaStripProps = {
  item: Record<string, unknown>;
  pageTitle: string;
  userName: string;
  addressLine: string;
  accent: {
    infoBadge: string;
    infoDot: string;
    reviewBtn: string;
    addressBadge: string;
  };
  compact?: boolean;
  /** 구직 카드: 급구 칩을 메타 묶음(예전 평점 자리)에 표시 */
  showUrgent?: boolean;
  /** SubPageView 상황판 — 모집인원 칩 톤 오버라이드 */
  headcountChipClassName?: string;
  headcountDotClassName?: string;
  showRemainingDays?: boolean;
  remainingDays?: number;
  /** all=기존 / address=주소·면접후채용 / benefits=모집인원·복리(풀폭용) */
  section?: 'all' | 'address' | 'benefits';
};

const RecruitListingMetaStrip: React.FC<RecruitListingMetaStripProps> = ({
  item,
  pageTitle,
  userName,
  addressLine,
  accent,
  compact = false,
  showUrgent = false,
  headcountChipClassName,
  headcountDotClassName,
  showRemainingDays,
  remainingDays,
  section = 'all',
}) => {
  const gap = compact ? 'gap-1' : 'gap-1.5';
  const isSeeker = String(item.type || '') === 'seeker';
  const isPosting = String(item.type || '') === 'posting';
  const isDailyWageMode = pageTitle === '일당';
  const isRecruitMode = pageTitle === '구직';
  const isComplexViewMode = pageTitle === '일당' || pageTitle === '아르바이트';
  const insuranceOn = !!(item as any).insurance;
  const severanceOn = !!(item as any).severance;
  const nationality = String((item as any).nationality || '').trim();
  const showInterview =
    isRecruitMode && isPosting && isInterviewHireAfterListing(item as Record<string, unknown>);
  const showLongTerm = isDailyWageMode && !!(item as any).isLongTerm;

  const headcountActive =
    headcountChipClassName != null
      ? headcountChipClassName.includes('bg-') && !headcountChipClassName.includes('white/20')
      : isSeeker
        ? Number((item as any).recruitCurrent || 0) > 0 ||
          (isComplexViewMode && isPosting)
        : isRecruitMode || (isComplexViewMode && isPosting)
          ? recruitHeadcountBadgeActive(item)
          : Number((item as any).recruitCurrent || 0) > 0 ||
            (isComplexViewMode && isPosting);

  const headcountLabel =
    isRecruitMode || (isComplexViewMode && isPosting)
      ? formatRecruitHeadcountLabel(item, { postingListStyle: true })
      : formatRecruitHeadcountLabel(item);
  const headcountParts =
    isRecruitMode || (isComplexViewMode && isPosting)
      ? formatRecruitHeadcountParts(item)
      : null;

  const addressRow = (
    <div className={`${listingMetaGroupShell} w-full min-w-0`}>
      <div className={`flex w-full min-w-0 flex-nowrap items-stretch ${gap}`}>
        <span
          className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center overflow-hidden rounded-md px-1.5 py-0.5 text-center text-[9px] font-bold leading-tight tracking-tight ${accent.addressBadge}`}
        >
          <span className="min-w-0 max-w-full overflow-hidden text-center leading-tight whitespace-nowrap">
            {(addressLine || '—').replace(/\s+/g, ' ').trim() || '—'}
          </span>
        </span>
        {showLongTerm ? (
          <span
            className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center rounded-md border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold leading-tight tracking-tight whitespace-nowrap text-emerald-200`}
          >
            장기일당
          </span>
        ) : null}
        <span
          className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center px-1.5 py-0.5 text-[9px] font-bold leading-tight tracking-tight whitespace-nowrap ${
            showInterview
              ? 'rounded-md border border-violet-400/50 bg-violet-500/22 text-violet-100'
              : listingChipInactive
          }`}
        >
          {showInterview ? '면접후채용' : '\u00a0'}
        </span>
      </div>
    </div>
  );

  const benefitsRow = (
    <div className={`${listingMetaGroupShell} w-full min-w-0`}>
      <div className={`flex w-full min-w-0 flex-nowrap items-stretch ${gap}`}>
        {shouldShowHeadcountChipOnListingCard(item) ? (
          <span
            className={
              headcountChipClassName
                ? `${headcountChipClassName} ${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] shrink-0 items-center justify-center gap-1 whitespace-nowrap px-1.5`
                : `${LISTING_CHIP_TEXT} inline-flex min-h-[1.625rem] shrink-0 items-center justify-center gap-1 whitespace-nowrap px-1.5 ${
                    headcountActive ? listingChipActiveInsurance : listingChipInactive
                  }`
            }
          >
            {headcountDotClassName ? (
              <span className={headcountDotClassName} aria-hidden />
            ) : (
              <Users size={9} className="shrink-0 opacity-90" aria-hidden />
            )}
            <span className="shrink-0 whitespace-nowrap">
              {headcountParts ? (
                <>
                  {recruitHeadcountLabelPrefix(item)}{' '}
                  <span
                    className={
                      headcountParts.completed > 0
                        ? 'font-black text-yellow-300 drop-shadow-[0_0_6px_rgba(253,224,71,0.45)]'
                        : ''
                    }
                  >
                    {headcountParts.completed}
                  </span>
                  /{headcountParts.total}명
                </>
              ) : (
                headcountLabel
              )}
            </span>
          </span>
        ) : null}

        {isPosting || isSeeker ? (
          <>
            <span
              className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center px-1 ${LISTING_CHIP_TEXT} ${insuranceOn ? listingChipActiveInsurance : listingChipInactive}`}
            >
              4대보험
            </span>
            <span
              className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center px-1 ${LISTING_CHIP_TEXT} ${severanceOn ? listingChipActiveSeverance : listingChipInactive}`}
            >
              퇴직금
            </span>
          </>
        ) : null}

        <span
          className={`inline-flex min-h-[1.625rem] min-w-0 flex-1 basis-0 items-center justify-center truncate px-1 ${LISTING_CHIP_TEXT} ${
            nationality ? getNationalityStyles(nationality) : listingChipInactive
          }`}
        >
          {nationality || '해당없음'}
        </span>

        {isSeeker && (item as any).hasLicense ? (
          <span
            className={`inline-flex min-h-[1.625rem] shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-emerald-200 ${LISTING_CHIP_TEXT}`}
          >
            <CreditCard size={9} aria-hidden /> 면허증
          </span>
        ) : null}
        {isSeeker && (item as any).hasCert ? (
          <span
            className={`inline-flex min-h-[1.625rem] shrink-0 items-center gap-1 rounded-md border border-blue-400/45 bg-blue-500/20 px-2 py-0.5 text-blue-200 ${LISTING_CHIP_TEXT}`}
          >
            <Award size={9} aria-hidden /> 자격증
          </span>
        ) : null}

        {showUrgent && isPosting && !!(item as any).isUrgent ? <GujikListingUrgentChip /> : null}

        {showRemainingDays && item.name === userName && remainingDays != null ? (
          <span
            className={`inline-flex shrink-0 min-h-[1.625rem] items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-rose-200 ${LISTING_CHIP_TEXT}`}
          >
            <Clock size={9} aria-hidden />
            잔여 {remainingDays}일
          </span>
        ) : null}

        {isSeeker && Number((item as any).recruitTotal || 0) > 0 ? (
          <span
            className={`inline-flex shrink-0 min-h-[1.625rem] items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-white/80 ${LISTING_CHIP_TEXT}`}
          >
            <Users size={9} aria-hidden />
            잔여{' '}
            {Math.max(
              0,
              Number((item as any).recruitTotal || 0) - Number((item as any).recruitCurrent || 0),
            )}
            명
          </span>
        ) : null}
      </div>
    </div>
  );

  if (section === 'address') return addressRow;
  if (section === 'benefits') return benefitsRow;

  return (
    <div className={`flex flex-col ${compact ? 'gap-1' : 'gap-1.5'}`}>
      {addressRow}
      {benefitsRow}
    </div>
  );
};

export default React.memo(RecruitListingMetaStrip);
