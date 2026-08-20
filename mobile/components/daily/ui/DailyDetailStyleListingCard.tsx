/**
 * 일당 상세(DailyDetailView)와 동일한 카드 레이아웃 — 목록동에서 재사용.
 */
import {
  formatCompanyMemberNoForDisplay,
  formatPersonalMemberNoDisplay,
} from './../../../services/daily/dailyPlatform';
import React from 'react';
import {
  parseJobListingRating,
  resolveJobListingAge,
  registrantDisplayName,
  registrantMemberNoRaw,
  registrantCompanyMemberNoRaw,
  isRecruitEmployerAuthorListing,
} from '../../mobile/utils/listingAuthorDisplay';
import { formatDailyListingAddressSidoSigungu } from '../../../services/daily/dailyListingAddresses';
import { DAILY_PAGE_TITLE } from '../../../services/daily/dailyUiCanonical';
import DailyListingCardExpandedBody from '../DailyListingCardExpandedBody';
import DailyListingMetaStrip from './DailyListingMetaStrip';
import DailyListingRatingStars from './DailyListingRatingStars';
import DailyListingUrgentChip from './DailyListingUrgentChip';
import { resolveDailyRegistrantListingImage } from '../../../services/daily/dailyRegistrantListingImage';
import type { RecruitActiveMhCountIndex } from '../../../services/daily/dailyMhRows';
import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../../mobile/constants/recruitMemberPhotoLayout';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../../mobile/common/listingReceiptNoDisplay';

export type DailyDetailStyleListingCardProps = {
  item: Record<string, unknown>;
  userName: string;
  listPageAccent?: Record<string, string>;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  onOpenReviews?: (registrantName: string) => void;
};

const DEFAULT_ACCENT = {
  infoBadge: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
  infoDot: 'bg-cyan-400',
  reviewBtn:
    'border-amber-400/95 bg-amber-500/50 text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.45)] hover:bg-amber-500/65 hover:border-amber-300',
  addressBadge: 'bg-slate-950 border border-amber-400/90 text-white shadow-none',
};

const DailyDetailStyleListingCard: React.FC<DailyDetailStyleListingCardProps> = ({
  item,
  userName,
  listPageAccent,
  listingPool,
  mhCountIndex,
  onOpenReviews,
}) => {
  const menu = DAILY_PAGE_TITLE.DAILY;
  const accent = { ...DEFAULT_ACCENT, ...(listPageAccent || {}) };
  const isMyPost = String(item.name || '').trim() === String(userName || '').trim();
  const listingImage = (item as { matchDetailApplicantHeader?: boolean }).matchDetailApplicantHeader
    ? String((item as { image?: string }).image || '').trim() || resolveDailyRegistrantListingImage(item)
    : resolveDailyRegistrantListingImage(item);
  const isSeeker =
    String(item.type || '') === 'seeker' ||
    !!(item as { matchDetailApplicantHeader?: boolean }).matchDetailApplicantHeader;

  return (
    <div className="relative mx-auto w-full max-w-full min-w-0 rounded-[1.5rem] border-[3px] border-white/40 bg-slate-900 shadow-xl">
      <div className="relative w-full overflow-hidden bg-slate-900">
        <div className="relative z-10 p-3 pt-3">
          <div className="mb-2 flex items-end gap-3">
            <div className={`flex ${RECRUIT_MEMBER_PHOTO_COL} flex-col`}>
              <div className={`relative isolate ${RECRUIT_MEMBER_PHOTO_BOX} overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg [contain:layout]`}>
                {listingImage ? (
                  <>
                    <img
                      src={listingImage}
                      className="ilk-sharp-media block h-full w-full min-h-0 min-w-0 select-none object-cover object-center"
                      alt={String(item.name || '')}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    {!!(item as { isUrgent?: boolean }).isUrgent && (
                      <DailyListingUrgentChip imageCorner />
                    )}
                  </>
                ) : (
                  <div className="relative flex h-full w-full items-center justify-center text-[10px] font-bold text-white/20">
                    이미지 없음
                    {!!(item as { isUrgent?: boolean }).isUrgent && (
                      <DailyListingUrgentChip imageCorner />
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
              <h3
                className={`min-w-0 flex-1 break-words pr-1 text-[15px] font-black leading-snug text-white sm:pr-2 ${isMyPost ? 'pr-14 sm:pr-16' : ''}`}
              >
                {String(item.name ?? '')}
                {isSeeker
                  ? (() => {
                      const a = resolveJobListingAge(item);
                      return a != null ? (
                        <span className="ml-1 text-[11px] font-normal text-white/50">({a}세)</span>
                      ) : null;
                    })()
                  : null}
              </h3>
              <div className="space-y-0.5">
                {(() => {
                  const isEnt = isRecruitEmployerAuthorListing(item, menu);
                  const corpNo =
                    registrantCompanyMemberNoRaw(item) ?? registrantMemberNoRaw(item);
                  return (
                    <ListingMemberNoLines
                      kind={isEnt ? 'company' : 'personal'}
                      memberNo={
                        isEnt
                          ? formatCompanyMemberNoForDisplay(corpNo)
                          : formatPersonalMemberNoDisplay(
                              registrantMemberNoRaw(item) ??
                                (item as { authorUserId?: string }).authorUserId,
                            )
                      }
                    />
                  );
                })()}
                <ListingReceiptNoLines
                  receiptNo={(item as { listingReceiptNo?: string }).listingReceiptNo}
                />
              </div>
              <DailyListingMetaStrip
                item={item}
                pageTitle={menu}
                userName={userName}
                addressLine={
                  formatDailyListingAddressSidoSigungu(item) ||
                  String((item as { addressListSummary?: string }).addressListSummary || '').trim()
                }
                accent={accent}
                compact={false}
                showUrgent={false}
                section="address"
              />
              <DailyListingRatingStars
                rating={parseJobListingRating(item)}
                onClick={
                  onOpenReviews
                    ? (e) => {
                        e.stopPropagation();
                        onOpenReviews(
                          registrantDisplayName(item) || String(item.name || ''),
                        );
                      }
                    : undefined
                }
                className="w-full justify-center"
              />
            </div>
          </div>
          <div className="mb-2">
            <DailyListingMetaStrip
              item={item}
              pageTitle={menu}
              userName={userName}
              addressLine={
                formatDailyListingAddressSidoSigungu(item) ||
                String((item as { addressListSummary?: string }).addressListSummary || '').trim()
              }
              accent={accent}
              compact={false}
              showUrgent={false}
              section="benefits"
            />
          </div>
          <DailyListingCardExpandedBody
            item={item as Record<string, unknown> & Record<string, unknown>}
            pageTitle={menu}
            pageAccent={accent}
            listingPool={listingPool}
            mhCountIndex={mhCountIndex ?? null}
            recruitDetailView
            dailyDetailView
          />
        </div>
      </div>
    </div>
  );
};

export default DailyDetailStyleListingCard;

