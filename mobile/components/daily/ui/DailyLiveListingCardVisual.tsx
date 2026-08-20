/**
 * 일당 목록 카드와 동일한 시각 구조 — 상세 시트 등에서 재사용.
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
import type { RecruitActiveMhCountIndex } from '../../../services/daily/dailyMatchHelpers';
import DailyListingCardExpandedBody, {
  type DailyListingCardExpandedBodyProps,
} from '../DailyListingCardExpandedBody';
import DailyListingMetaStrip from './DailyListingMetaStrip';
import DailyListingRatingStars from './DailyListingRatingStars';
import DailyListingUrgentChip from './DailyListingUrgentChip';
import { resolveDailyRegistrantListingImage } from '../../../services/daily/dailyRegistrantListingImage';

import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../../mobile/constants/recruitMemberPhotoLayout';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../../mobile/common/listingReceiptNoDisplay';
import { resolveMobileListingCardBorderClass } from '../../mobile/common/mobileListingCardShell';

const LIST_CARD_REP_IMAGE_BOX = RECRUIT_MEMBER_PHOTO_BOX;
const LIST_CARD_REP_IMAGE_COL = RECRUIT_MEMBER_PHOTO_COL;

const ratingBadgeVisible =
  'border-amber-400/95 bg-amber-500/50 text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.45)] hover:bg-amber-500/65 hover:border-amber-300';

const MENU_PAGE_ACCENT = {
  infoBadge: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
  infoDot: 'bg-emerald-300',
  reviewBtn: 'border-amber-400/95 bg-amber-500/50 text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.45)] hover:bg-amber-500/65 hover:border-amber-300',
  addressBadge: 'bg-slate-950 border border-amber-400/90 text-white shadow-none',
};

/** 목록 카드와 동일: 시·도 + 시·군·구 (SubPageView `formatAddressSidoSigungu` 와 동일 로직) */
function formatAddressSidoSigungu(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  if (!s) return '';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];

  const out: string[] = [parts[0]];
  let i = 1;
  while (i < parts.length) {
    const p = parts[i];
    out.push(p);
    if (/(시|군|구)$/.test(p)) {
      if (p.endsWith('시') && i + 1 < parts.length && /구$/.test(parts[i + 1])) {
        out.push(parts[i + 1]);
      }
      return out.join(' ');
    }
    i += 1;
    if (i > 8) break;
  }
  return out.join(' ');
}

export type DailyLiveListingCardVisualProps = {
  item: Record<string, unknown>;
  pageTitle: string;
  userName: string;
  onOpenReviews?: (registrantName: string) => void;
  /** SubPageView `pageAccent` — 있으면 목록과 동일 톤(상세 하단 블록에도 사용) */
  listPageAccent?: Record<string, string>;
  /** 목록 카드와 동일: 도로·일정·메시지·급여 푸터 */
  includeExpandedBottom?: boolean;
  /** true면 외곽 테두리 없음 — GuinListingCard 등 단일 카드 셸 안에 삽입 */
  embedded?: boolean;
  /** 구인 카드 — MH 풀·인덱스(매칭 취소 후 구인중 즉시 반영) */
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  /** 구인 상세 — 근무기간·근무시간·휴무형태 그리드 표시 */
  guinDetailView?: boolean;
  /** 구직·일당·아르바이트 상세 — 숙련도·근무정보 그리드 표시 */
  recruitDetailView?: boolean;
  /** 목록 카드 — 요약만(상세 메시지·등록 필드는 상세 페이지) */
  listSummaryOnly?: boolean;
};

const DailyLiveListingCardVisual: React.FC<DailyLiveListingCardVisualProps> = ({
  item,
  pageTitle,
  userName,
  onOpenReviews,
  listPageAccent,
  includeExpandedBottom,
  embedded = false,
  listingPool,
  mhCountIndex,
  guinDetailView = false,
  recruitDetailView: recruitDetailViewProp,
  listSummaryOnly = false,
  onClick,
  isMatching,
  isWaiting,
  className,
}) => {
  const recruitDetailView = recruitDetailViewProp ?? guinDetailView ?? false;
  const listingImage = resolveDailyRegistrantListingImage(item);
  const accent = { ...MENU_PAGE_ACCENT, ...(listPageAccent || {}) } as Record<string, string>;
  const isSeeker = String(item.type || '') === 'seeker';
  const isLiveRecruitFourPage = true;
  const isMyPost = String(item.name || '').trim() === String(userName || '').trim();
  const jobSearchCardCompact = false;
  const cardRecruitDesign = true;
  const cardLayoutUnified = true;
  const isRecruitMode = false;
  const showImageUrgent =
    isRecruitMode && String(item.type || '') === 'posting' && !!(item as any).isUrgent;

  let shellClass = embedded
    ? 'relative w-full overflow-hidden bg-slate-900'
    : 'relative w-full overflow-hidden rounded-[1.5rem] bg-slate-900 ';

  if (!embedded) {
    shellClass += resolveMobileListingCardBorderClass({ isMatching, isWaiting });
  }

  return (
    <div className={`${shellClass} ${className || ''}`.trim()} onClick={onClick}>
      <div className={`relative z-10 ${cardRecruitDesign ? 'p-3 pt-3' : 'p-3.5 pt-4'}`}>
        <div className={`flex items-end ${cardRecruitDesign ? 'mb-2 gap-3' : 'mb-3 gap-3.5'}`}>
          <div className={`flex ${LIST_CARD_REP_IMAGE_COL} flex-col`}>
            <div
              className={`relative ${LIST_CARD_REP_IMAGE_BOX} overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]`}
            >
              {listingImage ? (
                <>
                  <img
                    src={listingImage}
                    className="block h-full w-full min-h-0 min-w-0 select-none object-cover object-center ilk-sharp-media"
                    alt={String(item.name || '')}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  {showImageUrgent ? <DailyListingUrgentChip imageCorner /> : null}
                </>
              ) : (
                <div className="relative flex h-full w-full items-center justify-center text-white/20 text-[10px] font-bold">
                  이미지 없음
                  {showImageUrgent ? <DailyListingUrgentChip imageCorner /> : null}
                </div>
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
            <div className="flex items-start justify-between gap-2">
              <h3
                className={`min-w-0 flex-1 font-black leading-snug text-white ${cardLayoutUnified ? `text-[15px] break-words ${isMyPost ? 'pr-14 sm:pr-16' : 'pr-1 sm:pr-2'}` : 'truncate pr-20 text-[16px]'}`}
              >
                {String(item.name ?? '')}
                {isSeeker &&
                  (() => {
                    const a = resolveJobListingAge(item);
                    return a != null ? (
                      <span
                        className={`ml-1 font-normal text-white/50 ${cardLayoutUnified ? 'text-[11px]' : 'text-xs'}`}
                      >
                        ({a}세)
                      </span>
                    ) : null;
                  })()}
              </h3>
            </div>

            {isSeeker ? (
              <div className="space-y-0.5">
                <ListingMemberNoLines
                  kind="personal"
                  memberNo={formatPersonalMemberNoDisplay(
                    (item as any).memberNo ?? (item as any).authorMemberNo ?? (item as any).authorUserId,
                  )}
                />
                {isLiveRecruitFourPage ? (
                  <ListingReceiptNoLines receiptNo={(item as any).listingReceiptNo} />
                ) : null}
              </div>
            ) : null}

            {!isSeeker && isLiveRecruitFourPage ? (
              <div className="space-y-0.5">
                {(() => {
                  const isEnt = isRecruitEmployerAuthorListing(item, pageTitle);
                  const corpNo =
                    registrantCompanyMemberNoRaw(item) ?? registrantMemberNoRaw(item);
                  return (
                    <ListingMemberNoLines
                      kind={isEnt ? 'company' : 'personal'}
                      memberNo={
                        isEnt
                          ? formatCompanyMemberNoForDisplay(corpNo)
                          : formatPersonalMemberNoDisplay(
                              registrantMemberNoRaw(item) ?? (item as any).authorUserId,
                            )
                      }
                    />
                  );
                })()}
                <ListingReceiptNoLines receiptNo={(item as any).listingReceiptNo} />
              </div>
            ) : null}

            {cardLayoutUnified ? (
              <>
                <DailyListingMetaStrip
                  item={item}
                  pageTitle={pageTitle}
                  userName={userName}
                  addressLine={formatAddressSidoSigungu(String((item as any).address || ''))}
                  accent={accent}
                  compact={jobSearchCardCompact}
                  showUrgent={false}
                  section="address"
                />
                {isLiveRecruitFourPage ? (
                  <DailyListingRatingStars
                    rating={parseJobListingRating(item)}
                    onClick={
                      onOpenReviews
                        ? (e) => {
                            e.stopPropagation();
                            onOpenReviews(registrantDisplayName(item) || String(item.name || ''));
                          }
                        : undefined
                    }
                    className="w-full justify-center"
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {cardLayoutUnified ? (
          <div className="mb-2">
            <DailyListingMetaStrip
              item={item}
              pageTitle={pageTitle}
              userName={userName}
              addressLine={formatAddressSidoSigungu(String((item as any).address || ''))}
              accent={accent}
              compact={jobSearchCardCompact}
              showUrgent={false}
              section="benefits"
            />
          </div>
        ) : null}
        {includeExpandedBottom && listPageAccent ? (
          <DailyListingCardExpandedBody
            item={item as Record<string, unknown> & Record<string, any>}
            pageTitle={pageTitle}
            pageAccent={listPageAccent as DailyListingCardExpandedBodyProps['pageAccent']}
            listingPool={listingPool}
            mhCountIndex={mhCountIndex}
            recruitDetailView={recruitDetailView}
            guinDetailView={guinDetailView}
            listSummaryOnly={listSummaryOnly || (!recruitDetailView && !guinDetailView)}
          />
        ) : null}
      </div>
    </div>
  );
};

export default React.memo(DailyLiveListingCardVisual);

export type { DailyListingCardExpandedBodyProps } from '../DailyListingCardExpandedBody';
