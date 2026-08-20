/**
 * ?�당 ?�세 �? */
import {
  formatCompanyMemberNoForDisplay,
  formatPersonalMemberNoDisplay,
} from './../../services/daily/dailyPlatform';
import React, { useMemo, useEffect, useState } from 'react';
import {
  DAILY_PAGE_TITLE,
  DAILY_STATUS,
  resolveDailyDetailPageTitle,
} from '../../services/daily/dailyUiCanonical';
import { AppView, UserRole } from '../../types';
import JobLocationMap from '../common/map/JobLocationMap';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../constants/mapUi';
import { getItemId } from '../mobile/utils/itemHelpers';
import MobilePremiumBackButton from '../mobile/common/MobilePremiumBackButton';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import {
  RecruitListingDetailMatchFooter,
  TradeListingDetailOwnerFooter,
} from '../mobile/common/TradeListingDetailUi';
import { MobileListingDetailFooterDock } from '../mobile/common/MobileListingDetailFooterDock';
import {
  MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS,
  MOBILE_TRADE_DETAIL_SCROLL_CLASS,
} from '../mobile/common/mobileListingCardShell';
import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../mobile/constants/recruitMemberPhotoLayout';

import { recruitMatchDisabledReason, recruitMatchDisabledButtonLabel, isRecruitSlotsFull, recruitListingHasApplicants } from '../../services/daily/dailyMatchHelpers';
import {
  getListingApplyLabels,
  resolveListingApplyButtonState,
} from './../../services/daily/dailyPlatform';
import {
  resolveDailyListingAddress,
  formatDailyListingAddressSidoSigungu,
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
} from '../../services/daily/dailyListingAddresses';
import { buildDailyListingDetailMapProps } from '../../services/daily/dailyMatchMap';
import { listingHasMenuRegistrationAddress } from '../../services/map/recruitListingMapShared';
import { isDailyMenuOwner } from '../../services/daily/dailyMenuRules';
import { showAppAlert } from '../../services/ui/appAlertStore';

import { DailyPostingRow } from '../../services/daily/dailyTypes';

import {
  parseJobListingRating,
  registrantDisplayName,
  registrantMemberNoRaw,
  registrantCompanyMemberNoRaw,
  isRecruitEmployerAuthorListing,
} from '../mobile/utils/listingAuthorDisplay';
import DailyListingCardExpandedBody from './DailyListingCardExpandedBody';
import DailyListingMetaStrip from './ui/DailyListingMetaStrip';
import DailyListingRatingStars from './ui/DailyListingRatingStars';
import DailyListingUrgentChip from './ui/DailyListingUrgentChip';
import { resolveDailyRegistrantListingImage } from '../../services/daily/dailyRegistrantListingImage';
import DailyDetailTitleBar from './ui/DailyDetailTitleBar';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../mobile/common/listingReceiptNoDisplay';

export type DailyDetailViewProps = {
  open: boolean;
  item: DailyPostingRow | null;
  /** `GET /api/daily/:id` 로딩 �?*/
  detailLoading?: boolean;
  /** ?�건 API ?�답 ?�신 ?�료 ??false �?목록 미리보기�??�시 */
  detailReady?: boolean;
  detailError?: string | null;
  userName: string;
  userRole: UserRole;
  authUserId?: string;
  mySignupAddress: string;
  listPageAccent: Record<string, string>;
  setCurrentView: (view: AppView) => void;
  displayLoginName: string;
  onOpenMenu: () => void;
  headerShellClassName: string;
  headerTitleClassName: string;
  headerUserClassName: string;
  stickyTopBar: boolean;
  onOpenReviews?: (registrantName: string) => void;
  onClose: () => void;
  onEdit: (row: DailyPostingRow) => void;
  onDelete: (id: string | number) => void;
  onMatch: (row: DailyPostingRow) => void;
  allItems?: ReadonlyArray<DailyPostingRow>;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: import('../../services/daily/dailyMatchHelpers').RecruitActiveMhCountIndex | null;
  layoutMode?: 'fullOverlay' | 'belowAppTopBar';
};

const DailyDetailView: React.FC<DailyDetailViewProps> = ({
  open,
  item,
  detailLoading = false,
  detailReady = true,
  detailError = null,
  userName,
  userRole,
  authUserId,
  mySignupAddress,
  listPageAccent,
  setCurrentView,
  displayLoginName,
  onOpenMenu,
  headerShellClassName,
  headerTitleClassName,
  headerUserClassName,
  stickyTopBar,
  onOpenReviews,
  onClose,
  onEdit,
  onDelete,
  onMatch,
  allItems,
  listingPool,
  mhCountIndex,
  layoutMode = 'belowAppTopBar',
}) => {
  const uid = String(authUserId || '').trim();
  const menu = DAILY_PAGE_TITLE.DAILY;
  const barTitle = resolveDailyDetailPageTitle(item);
  const isOwner = useMemo(() => {
    if (!item) return false;
    return isDailyMenuOwner(item as Record<string, unknown>, {
      userName,
      authUserId: uid || undefined,
    });
  }, [item, userName, uid]);

  const listingWorkAddr = item
    ? resolveDailyListingAddress(item as Record<string, unknown>)
    : '';

  const authorUid = useMemo(
    () =>
      String(
        (item as { authorUserId?: string; userId?: string } | null)?.authorUserId ||
          (item as { userId?: string } | null)?.userId ||
          '',
      ).trim(),
    [item],
  );

  const needsSignupBundle = !!item && !listingHasMenuRegistrationAddress(item as Record<string, unknown>);

  const [registrantBundle, setRegistrantBundle] = useState<MemberSignupAddressBundle | null>(null);
  const [registrantFetchDone, setRegistrantFetchDone] = useState(false);

  const listingId = useMemo(
    () => String(item ? getItemId(item as Record<string, unknown>) : '').trim(),
    [item],
  );

  useEffect(() => {
    if (!open || !item || !needsSignupBundle) {
      setRegistrantBundle(null);
      setRegistrantFetchDone(true);
      return;
    }
    const fromRow = String(
      (item as { registrantSignupAddress?: string }).registrantSignupAddress || '',
    ).trim();
    if (!authorUid) {
      const fallback = fromRow || (isOwner ? String(mySignupAddress || '').trim() : '');
      setRegistrantBundle(fallback ? { address: fallback } : null);
      setRegistrantFetchDone(true);
      return;
    }
    setRegistrantBundle(null);
    setRegistrantFetchDone(false);
    let cancelled = false;
    void fetchMemberSignupAddressBundle(authorUid).then((bundle) => {
      if (cancelled) return;
      const addr = String(bundle.address || fromRow || '').trim();
      setRegistrantBundle(addr || bundle.geo ? { address: addr, geo: bundle.geo } : null);
      setRegistrantFetchDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open, listingId, authorUid, isOwner, needsSignupBundle, mySignupAddress]);

  const showMatch = useMemo(() => {
    if (!item || isOwner) return false;
    const t = String((item as any).type || '').trim();
    if (t === 'seeker') return userRole === UserRole.EMPLOYER;
    return userRole === UserRole.WORKER;
  }, [item, isOwner, userRole]);

  const slotsDisabledReason = useMemo(
    () => recruitMatchDisabledReason(item as Record<string, unknown> | null),
    [item],
  );
  const applyButton = useMemo(() => {
    if (!item) return getListingApplyLabels(menu);
    const oid = getItemId(item as Record<string, unknown>);
    const state = resolveListingApplyButtonState(
      menu,
      oid as string | number,
      (allItems ?? []) as ReadonlyArray<Record<string, unknown>>,
      { userName, authUserId: uid || undefined },
    );
    return state;
  }, [item, menu, allItems, userName, uid]);
  const buttonLabel =
    'label' in applyButton ? applyButton.label : applyButton.idle;
  const buttonAlreadyApplied =
    'alreadyApplied' in applyButton ? applyButton.alreadyApplied : false;
  const buttonDisabledReason =
    slotsDisabledReason ||
    ('disabledReason' in applyButton ? applyButton.disabledReason : '') ||
    '';
  const matchDisabledReason =
    buttonDisabledReason ||
    (buttonAlreadyApplied ? '?��? ?�당매칭 진행 중인 건입?�다. ?�당매칭 ??��???�인??주세??' : '');
  const matchDisabledButtonLabel = recruitMatchDisabledButtonLabel(menu, item as any);
  const slotsFull = isRecruitSlotsFull(item as Record<string, unknown> | null);
  const showMatchDisabledLabel =
    !!matchDisabledReason && (!!slotsDisabledReason || slotsFull);

  const mapProps = useMemo(() => {
    if (!item) {
      return {
        workplaceAddress: '',
        originAddress: '',
        routeLineHidden: true,
        showMap: false,
      };
    }
    return buildDailyListingDetailMapProps({
      item: item as Record<string, unknown>,
      mySignupAddress: String(mySignupAddress || ''),
      isOwner,
      registrantSignupAddress: registrantBundle?.address,
      registrantSignupGeo: registrantBundle?.geo,
    });
  }, [item, mySignupAddress, isOwner, registrantBundle]);

  const mapAddressReady = registrantFetchDone;
  const mapWorkplaceAddr = mapProps.workplaceAddress || listingWorkAddr;
  const showDetailMap = Boolean(
    detailReady &&
      mapAddressReady &&
      (mapProps.showMap ||
        mapProps.workplaceCoords ||
        (mapWorkplaceAddr &&
          mapWorkplaceAddr !== '\u2014' &&
          mapWorkplaceAddr !== '\uBBF8\uC785\uB825')),
  );

  useEffect(() => {
    if (!open || !item) return;
    const st = String((item as any).status || '').trim();
    const matchLost = (item as any).matchLost === true;
    if (
      st === DAILY_STATUS.ORIGIN_MATCH_COMPLETE ||
      st === DAILY_STATUS.CANCELLED_SHORT ||
      st === DAILY_STATUS.FAILED ||
      matchLost
    ) {
      showAppAlert('종료???�당 글?�니??');
      onClose();
    }
  }, [open, item, onClose]);

  if (!open || !item) return null;

  const isMyPost = String(item.name || '').trim() === String(userName || '').trim();
  
  const accent = {
    infoBadge: 'bg-blue-500/15 border-blue-500/30 text-blue-300',
    infoDot: 'bg-blue-300',
    reviewBtn: 'border-amber-400/95 bg-amber-500/50 text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.45)] hover:bg-amber-500/65 hover:border-amber-300',
    addressBadge: 'bg-slate-950 border border-amber-400/90 text-white shadow-none',
    ...listPageAccent,
  };
  
  const listingImage = resolveDailyRegistrantListingImage(item as Record<string, unknown>);

  const belowAppTopBar = layoutMode === 'belowAppTopBar';
  const hasFooterDock = isOwner || showMatch;
  const scrollClass = hasFooterDock
    ? `${MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS}${belowAppTopBar ? '' : ' !pt-3'}`
    : `${MOBILE_TRADE_DETAIL_SCROLL_CLASS}${belowAppTopBar ? '' : ' !pt-3'}`;

  return (
    <div
      className={
        belowAppTopBar
          ? 'absolute inset-0 z-30 flex min-h-0 flex-col overflow-hidden bg-[#030712]'
          : 'fixed inset-0 z-[155] flex max-h-[100dvh] min-h-0 flex-col overflow-hidden bg-[#030712] pt-[env(safe-area-inset-top,0px)]'
      }
      role="dialog"
      aria-modal="true"
      aria-label={barTitle}
    >
      {belowAppTopBar ? (
        <DailyDetailTitleBar title={barTitle} onBack={onClose} />
      ) : (
        <MobileAppTopBar
          pageTitle={barTitle}
          displayLoginName={displayLoginName}
          setCurrentView={setCurrentView}
          onOpenMenu={onOpenMenu}
          stickyHeader={stickyTopBar}
          className={headerShellClassName}
          titleClassName={headerTitleClassName}
          userClassName={headerUserClassName}
          leading={<MobilePremiumBackButton onClick={onClose} ariaLabel="닫기" />}
        />
      )}

      <div className={scrollClass}>
        <div className="relative mx-auto w-full max-w-full min-w-0 rounded-[1.5rem] border-[3px] border-white/40 bg-slate-900 shadow-xl">
          <div className="relative w-full overflow-hidden bg-slate-900">
            <div className="relative z-10 p-3 pt-3">
              <div className="mb-2 flex items-end gap-3">
                <div className={`flex ${RECRUIT_MEMBER_PHOTO_COL} flex-col`}>
                  <div className={`relative ${RECRUIT_MEMBER_PHOTO_BOX} overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]`}>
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
                        {(item as any).isUrgent && (
                          <DailyListingUrgentChip imageCorner />
                        )}
                      </>
                    ) : (
                      <div className="relative flex h-full w-full items-center justify-center text-white/20 text-[10px] font-bold">
                        ?��?지 ?�음
                        {(item as any).isUrgent && (
                          <DailyListingUrgentChip imageCorner />
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className={`min-w-0 flex-1 font-black leading-snug text-white text-[15px] break-words ${isMyPost ? 'pr-14 sm:pr-16' : 'pr-1 sm:pr-2'}`}>
                      {String(item.name ?? '')}
                    </h3>
                  </div>

                  <div className="space-y-0.5">
                    {(() => {
                      const isEnt = isRecruitEmployerAuthorListing(
                        item as Record<string, unknown>,
                        menu,
                      );
                      const corpNo =
                        registrantCompanyMemberNoRaw(item as Record<string, unknown>) ??
                        registrantMemberNoRaw(item as Record<string, unknown>);
                      return (
                        <ListingMemberNoLines
                          kind={isEnt ? 'company' : 'personal'}
                          memberNo={
                            isEnt
                              ? formatCompanyMemberNoForDisplay(corpNo)
                              : formatPersonalMemberNoDisplay(
                                  registrantMemberNoRaw(item as Record<string, unknown>) ??
                                    (item as any).authorUserId,
                                )
                          }
                        />
                      );
                    })()}
                    <ListingReceiptNoLines receiptNo={(item as any).listingReceiptNo} />
                  </div>

                  <DailyListingMetaStrip
                    item={item as Record<string, unknown>}
                    pageTitle={menu}
                    userName={userName}
                    addressLine={
                      formatDailyListingAddressSidoSigungu(item as Record<string, unknown>) ||
                      formatDailyListingAddressSidoSigungu({
                        address: String((item as { addressListSummary?: string }).addressListSummary || '').trim(),
                      })
                    }
                    accent={accent}
                    compact={false}
                    showUrgent={false}
                    section="address"
                  />
                  <DailyListingRatingStars
                    rating={parseJobListingRating(item as Record<string, unknown>)}
                    onClick={
                      onOpenReviews
                        ? (e) => {
                            e.stopPropagation();
                            onOpenReviews(registrantDisplayName(item as Record<string, unknown>) || String(item.name || ''));
                          }
                        : undefined
                    }
                    className="w-full justify-center"
                  />
                </div>
              </div>
              <div className="mb-2">
                <DailyListingMetaStrip
                  item={item as Record<string, unknown>}
                  pageTitle={menu}
                  userName={userName}
                  addressLine={
                      formatDailyListingAddressSidoSigungu(item as Record<string, unknown>) ||
                      formatDailyListingAddressSidoSigungu({
                        address: String((item as { addressListSummary?: string }).addressListSummary || '').trim(),
                      })
                    }
                  accent={accent}
                  compact={false}
                  showUrgent={false}
                  section="benefits"
                />
              </div>
              {detailError ? (
                <div className="mb-2 rounded-lg border border-red-500/35 bg-red-950/40 px-3 py-2 text-center text-[11px] font-semibold text-red-200/90">
                  {detailError}
                </div>
              ) : null}
              {detailLoading && !detailReady ? (
                <div className="mb-2 rounded-lg border border-cyan-500/25 bg-cyan-950/30 px-3 py-2 text-center text-[11px] font-semibold text-cyan-100/90">
                  ?�세 ?�보�?불러?�는 중�?                </div>
              ) : null}
              <DailyListingCardExpandedBody
                item={item as Record<string, unknown> & Record<string, any>}
                pageTitle={menu}
                pageAccent={accent}
                listingPool={listingPool ?? (allItems as unknown as ReadonlyArray<Record<string, unknown>>)}
                mhCountIndex={mhCountIndex ?? null}
                recruitDetailView={detailReady}
                dailyDetailView={detailReady}
              />
            </div>
          </div>
        </div>

                <div className="mt-4">
          <div className="ilkkun-map-frame w-full min-w-0 overflow-hidden rounded-xl border border-white/50">
            <div className="ilkkun-double-frame-inner">
              {showDetailMap ? (
                <JobLocationMap
                  address={mapWorkplaceAddr}
                  geocodeAddress={mapWorkplaceAddr}
                  destinationCoords={mapProps.workplaceCoords}
                  originAddress={mapProps.routeLineHidden ? undefined : mapProps.originAddress}
                  originCoords={mapProps.routeLineHidden ? undefined : mapProps.originCoords}
                  routeLineHidden={mapProps.routeLineHidden}
                  infoBadgeLabel="근무지"
                  badgeStyle="folderTab"
                  chrome="listingDetail"
                  height={ILKKUN_MAP_SLOT_HEIGHT}
                  className="relative isolate w-full min-h-[300px] min-w-0"
                />
              ) : (
                <div
                  className="flex items-center justify-center text-[11px] text-white/40"
                  style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
                >
                  주소가 없어 지도를 표시할 수 없습니다.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {isOwner ? (
        <MobileListingDetailFooterDock>
          <TradeListingDetailOwnerFooter
            embedded
            onClose={onClose}
            onEdit={() => onEdit(item)}
            onDelete={() => {
              if (
                recruitListingHasApplicants(
                  item as Record<string, unknown>,
                  allItems as unknown as ReadonlyArray<Record<string, unknown>>,
                )
              ) {
                return;
              }
              const id = getItemId(item as Record<string, unknown>);
              if (id == null || id === '') return;
              onDelete(id);
            }}
            deleteDisabled={recruitListingHasApplicants(
              item as Record<string, unknown>,
              allItems as unknown as ReadonlyArray<Record<string, unknown>>,
            )}
            deleteDisabledReason="매칭 신청자가 있어 삭제할 수 없습니다"
          />
        </MobileListingDetailFooterDock>
      ) : null}

      {showMatch ? (
        <MobileListingDetailFooterDock>
          <RecruitListingDetailMatchFooter
            embedded
            onClose={onClose}
            onMatch={() => onMatch(item)}
            matchDisabledReason={matchDisabledReason || undefined}
            matchDisabledButtonLabel={matchDisabledButtonLabel}
            showMatchDisabledLabel={showMatchDisabledLabel}
            buttonLabel={buttonLabel}
          />
        </MobileListingDetailFooterDock>
      ) : null}
    </div>
  );
};

export default DailyDetailView;
