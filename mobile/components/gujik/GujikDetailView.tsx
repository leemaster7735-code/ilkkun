/**
 * 구직 ?�세 �? */
import {
  formatCompanyMemberNoForDisplay,
  formatPersonalMemberNoDisplay,
} from './../../services/gujik/gujikPlatform';
import React, { useMemo, useEffect, useState } from 'react';
import { SEEKER_PAGE_TITLE } from '../../services/gujik/gujikUiCanonical';
import { SEEKER_STATUS } from '../../services/gujik/gujikUiCanonical';
import { AppView, UserRole, isSuperAdmin } from '../../types';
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

import { recruitMatchDisabledReason, recruitMatchDisabledButtonLabel, isRecruitSlotsFull, recruitListingHasApplicants } from '../../services/gujik/gujikMatchHelpers';
import {
  getListingApplyLabels,
  resolveListingApplyButtonState,
} from './../../services/gujik/gujikPlatform';
import {
  formatGujikListingAddressSidoSigungu,
  fetchGujikDetailRegistrantAddressBundle,
  fetchGujikDetailViewerAddressBundle,
  memberSignupGeoFromProfile,
} from '../../services/gujik/gujikListingAddresses';
import type { MemberSignupAddressBundle } from '../../services/gujik/gujikListingAddresses';
import {
  buildGujikListingDetailMapProps,
  normalizeGujikListingMapAddress,
  resolveGujikDetailMapState,
} from '../../services/gujik/gujikMatchMap';
import { readCurrentLoginId } from '../../services/gujik/gujikPlatform';
import { isGujikMenuOwner, canMatchOnGujikMenu } from '../../services/gujik/gujikMenuRules';
import { showAppAlert } from '../../services/ui/appAlertStore';

import { GujikPostingRow } from '../../services/gujik/gujikTypes';
import GujikDetailLocationMap from './GujikDetailLocationMap';

import {
  parseJobListingRating,
  registrantDisplayName,
  registrantMemberNoRaw,
  registrantCompanyMemberNoRaw,
  isRecruitEmployerAuthorListing,
} from '../mobile/utils/listingAuthorDisplay';
import GujikListingCardExpandedBody from './GujikListingCardExpandedBody';
import GujikListingMetaStrip from './ui/GujikListingMetaStrip';
import GujikListingRatingStars from './ui/GujikListingRatingStars';
import GujikListingUrgentChip from './ui/GujikListingUrgentChip';
import { resolveGujikRegistrantListingImage } from '../../services/gujik/gujikRegistrantListingImage';
import GujikDetailTitleBar from './ui/GujikDetailTitleBar';
import { ListingMemberNoLines, ListingReceiptNoLines } from '../mobile/common/listingReceiptNoDisplay';

export type GujikDetailViewProps = {
  open: boolean;
  item: GujikPostingRow | null;
  /** `GET /api/gujik/:id` 로딩 �?*/
  detailLoading?: boolean;
  /** ?�건 API ?�답 ?�신 ?�료 ??false �?목록 미리보기�??�시 */
  detailReady?: boolean;
  detailError?: string | null;
  userName: string;
  userRole: UserRole;
  authUserId?: string;
  memberNo?: string;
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
  onEdit: (row: GujikPostingRow) => void;
  onDelete: (id: string | number) => void;
  onMatch: (row: GujikPostingRow) => void;
  allItems?: ReadonlyArray<GujikPostingRow>;
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: import('../../services/gujik/gujikMatchHelpers').RecruitActiveMhCountIndex | null;
  layoutMode?: 'fullOverlay' | 'belowAppTopBar';
};

const GujikDetailView: React.FC<GujikDetailViewProps> = ({
  open,
  item,
  detailLoading = false,
  detailReady = true,
  detailError = null,
  userName,
  userRole,
  authUserId,
  memberNo,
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
  const uid = String(authUserId || readCurrentLoginId() || '').trim();
  const menu = SEEKER_PAGE_TITLE.SEEKER;
  const barTitle = SEEKER_PAGE_TITLE.SEEKER_DETAIL;
  const isOwner = useMemo(() => {
    if (!item) return false;
    return isGujikMenuOwner(item as Record<string, unknown>, {
      userName,
      authUserId: uid || undefined,
      memberNo: String(memberNo || '').trim() || undefined,
      role: userRole,
    });
  }, [item, userName, uid, memberNo, userRole]);


  const authorUid = useMemo(
    () =>
      String(
        (item as { authorUserId?: string; userId?: string } | null)?.authorUserId ||
          (item as { userId?: string } | null)?.userId ||
          '',
      ).trim(),
    [item],
  );

  const [registrantBundle, setRegistrantBundle] = useState<MemberSignupAddressBundle | null>(null);
  const [viewerBundle, setViewerBundle] = useState<MemberSignupAddressBundle | null>(null);
  const [registrantFetchDone, setRegistrantFetchDone] = useState(false);
  const [viewerFetchDone, setViewerFetchDone] = useState(false);

  const listingId = useMemo(
    () => String(item ? getItemId(item as Record<string, unknown>) : '').trim(),
    [item],
  );

  const listingRegistrantSignupAddress = useMemo(
    () =>
      String(
        (item as { registrantSignupAddress?: string } | null)?.registrantSignupAddress || '',
      ).trim(),
    [item],
  );

  useEffect(() => {
    if (!open || !item) {
      setRegistrantBundle(null);
      setRegistrantFetchDone(false);
      return;
    }
    const fromRow = listingRegistrantSignupAddress;
    if (!authorUid) {
      const fallback =
        fromRow || (isOwner ? String(mySignupAddress || '').trim() : '');
      setRegistrantBundle(fallback ? { address: fallback } : null);
      setRegistrantFetchDone(true);
      return;
    }
    setRegistrantBundle(null);
    setRegistrantFetchDone(false);
    let cancelled = false;
    void fetchGujikDetailRegistrantAddressBundle(authorUid).then((bundle) => {
      if (cancelled) return;
      const apiAddr = normalizeGujikListingMapAddress(bundle.address);
      const addr = String(
        apiAddr || fromRow || (isOwner ? mySignupAddress : ''),
      ).trim();
      const geo =
        bundle.geo ||
        (isOwner ? memberSignupGeoFromProfile(authorUid) : undefined) ||
        (authorUid === uid ? memberSignupGeoFromProfile(uid) : undefined);
      setRegistrantBundle(addr || geo ? { address: addr, geo } : null);
      setRegistrantFetchDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open, listingId, authorUid, isOwner, mySignupAddress, uid, listingRegistrantSignupAddress]);

  useEffect(() => {
    if (!open || isOwner || !uid) {
      setViewerBundle(null);
      setViewerFetchDone(true);
      return;
    }
    setViewerBundle(null);
    setViewerFetchDone(false);
    let cancelled = false;
    void fetchGujikDetailViewerAddressBundle(uid).then((bundle) => {
      if (cancelled) return;
      const addr = String(bundle.address || mySignupAddress || '').trim();
      const geo = bundle.geo || memberSignupGeoFromProfile(uid);
      setViewerBundle(addr || geo ? { address: addr, geo } : null);
      setViewerFetchDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open, isOwner, uid, mySignupAddress]);

  const mapProps = useMemo(() => {
    if (!item) {
      return {
        workplaceAddress: '',
        originAddress: '',
        routeLineHidden: true,
        showMap: false,
      };
    }
    return buildGujikListingDetailMapProps({
      item: item as Record<string, unknown>,
      mySignupAddress: String(mySignupAddress || ''),
      userName,
      authUserId: uid,
      isOwner,
      relatedItems: ((allItems ?? listingPool) ?? []) as ReadonlyArray<Record<string, unknown>>,
      registrantSignupAddress: registrantBundle?.address,
      registrantSignupGeo: registrantBundle?.geo,
      viewerSignupAddress: viewerBundle?.address,
      viewerSignupGeo: viewerBundle?.geo,
    });
  }, [
    item,
    mySignupAddress,
    userName,
    uid,
    isOwner,
    allItems,
    listingPool,
    registrantBundle,
    viewerBundle,
  ]);

  const mapState = useMemo(
    () =>
      resolveGujikDetailMapState({
        isOwner,
        open,
        hasItem: Boolean(item),
        viewerUid: uid,
        registrantFetchDone,
        viewerFetchDone,
        registrantBundle,
        viewerBundle,
        mySignupAddress: String(mySignupAddress || ''),
        listingRegistrantSignupAddress,
        mapProps,
      }),
    [
      isOwner,
      open,
      item,
      uid,
      registrantFetchDone,
      viewerFetchDone,
      registrantBundle,
      viewerBundle,
      mySignupAddress,
      listingRegistrantSignupAddress,
      mapProps,
    ],
  );

  const showMatch = useMemo(() => {
    if (!item || isOwner) return false;
    return canMatchOnGujikMenu(userRole) || isSuperAdmin(userRole ?? null, userName || '');
  }, [item, isOwner, userRole, userName]);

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
    (buttonAlreadyApplied ? '?��? 구직매칭 진행 중인 건입?�다. 구직매칭 ??��???�인??주세??' : '');
  const matchDisabledButtonLabel = recruitMatchDisabledButtonLabel(menu, item as any);
  const slotsFull = isRecruitSlotsFull(item as Record<string, unknown> | null);
  const showMatchDisabledLabel =
    !!matchDisabledReason && (!!slotsDisabledReason || slotsFull);
  useEffect(() => {
    if (!open || !item) return;
    const st = String((item as any).status || '').trim();
    const matchLost = (item as any).matchLost === true;
    if (
      st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ||
      st === SEEKER_STATUS.CANCELLED_SHORT ||
      st === SEEKER_STATUS.FAILED ||
      matchLost
    ) {
      showAppAlert('종료??구직 글?�니??');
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
  
  const listingImage = resolveGujikRegistrantListingImage(item as Record<string, unknown>);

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
      aria-label="구직?�세"
    >
      {belowAppTopBar ? (
        <GujikDetailTitleBar title={barTitle} onBack={onClose} />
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
                          <GujikListingUrgentChip imageCorner />
                        )}
                      </>
                    ) : (
                      <div className="relative flex h-full w-full items-center justify-center text-white/20 text-[10px] font-bold">
                        ?��?지 ?�음
                        {(item as any).isUrgent && (
                          <GujikListingUrgentChip imageCorner />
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

                  <GujikListingMetaStrip
                    item={item as Record<string, unknown>}
                    pageTitle={menu}
                    userName={userName}
                    addressLine={
                      formatGujikListingAddressSidoSigungu(item as Record<string, unknown>) ||
                      formatGujikListingAddressSidoSigungu({
                        address: String((item as { addressListSummary?: string }).addressListSummary || '').trim(),
                      })
                    }
                    accent={accent}
                    compact={false}
                    showUrgent={false}
                    section="address"
                  />
                  <GujikListingRatingStars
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
                <GujikListingMetaStrip
                  item={item as Record<string, unknown>}
                  pageTitle={menu}
                  userName={userName}
                  addressLine={
                    formatGujikListingAddressSidoSigungu(item as Record<string, unknown>) ||
                    formatGujikListingAddressSidoSigungu({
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
              <GujikListingCardExpandedBody
                item={item as Record<string, unknown> & Record<string, any>}
                pageTitle={menu}
                pageAccent={accent}
                listingPool={listingPool ?? (allItems as unknown as ReadonlyArray<Record<string, unknown>>)}
                mhCountIndex={mhCountIndex ?? null}
                recruitDetailView={detailReady}
                gujikDetailView={detailReady}
              />
            </div>
          </div>
        </div>

                <div className="mt-4">
          <div className="ilkkun-map-frame w-full min-w-0 overflow-hidden rounded-xl border border-white/50">
            <div className="ilkkun-double-frame-inner">
              <GujikDetailLocationMap isOwner={isOwner} mapState={mapState} />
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

export default GujikDetailView;
