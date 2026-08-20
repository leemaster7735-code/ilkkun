import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { parseJobListingRating } from '../utils/listingAuthorDisplay';
import { appendDetailModalImageParams } from '../../../services/api/mediaUrl';
import StoreDetailTitleBar from './ui/StoreDetailTitleBar';
import StorePropertyDetailActionFooter from './ui/StorePropertyDetailActionFooter';
import StorePropertyDetailApplicantFooter from './ui/StorePropertyDetailApplicantFooter';
import {
  MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS,
  MOBILE_TRADE_DETAIL_OVERLAY_CLASS,
  MOBILE_TRADE_DETAIL_SCROLL_CLASS,
} from '../common/mobileListingCardShell';
import { MobileListingDetailFooterDock } from '../common/MobileListingDetailFooterDock';
import {
  buildStoreListingContractAmounts,
  formatPropertyListingDateLabel,
  formatStoreListingAddressSidoSigungu,
  getPropertyListingEndIso,
  getPropertyListingStartIso,
  resolveStoreListingMemberKind,
  resolveStoreListingMemberNoDisplay,
  resolveStoreListingReceiptNo,
  resolveStoreListingSellerName,
  resolveStoreListingTitle,
  resolveStorePropertyListingImage,
  resolveStorePropertyListingMapAddress,
} from '../common/storePropertyListingDisplay';
import StoreContractAmountPanel from '../common/StoreContractAmountPanel';
import StoreListingCardHeader from '../common/StoreListingCardHeader';
import StoreListingCardShell from '../common/StoreListingCardShell';
import StoreExtraPhotoDetailSections from '../common/StoreExtraPhotoDetailSections';
import {
  STORE_DETAIL_CARD_STACK,
  STORE_REG_SECTION_BODY,
  STORE_REG_SECTION_NUM,
  STORE_REG_SECTION_SHELL,
  STORE_REG_SECTION_SUBHEAD,
  STORE_REG_SECTION_TITLE,
} from '../common/storeListingSectionStyles';
import {
  TradeListingDetailMap,
  TradeListingDetailOwnerFooter,
} from '../common/TradeListingDetailUi';
import {
  fetchStoreTransferMatchHistories,
  peekStoreTransferMatchHistoriesForMatchTab,
} from '../../../services/storeTransfer/storeTransferMatchTabApi';
import { prepareStoreTransferMatchTabRows } from '../../../services/storeTransfer/storeTransferMatchTabPrep';
import {
  countActiveStoreTransferProgressForListing,
  resolveStoreTransferListingId,
} from '../../../services/storeTransfer/storeTransferProgressDisplay';
import { findApplicantStoreTransferProgressRow } from '../../../services/storeTransfer/storeTransferApplicantProgress';
import {
  buildStoreTransferMatchConfirmPayload,
  mergeStoreTransferMatchConfirmServerResponse,
  syncStoreTransferMatchConfirmToServer,
} from '../../../services/storeTransfer/storeTransferMatchConfirm';
import {
  buildStoreTransferMatchCancelPayload,
  syncStoreTransferMatchCancelToServer,
} from '../../../services/storeTransfer/storeTransferMatchCancel';
import {
  buildStoreTransferProgressCompletePayload,
  syncStoreTransferProgressCompleteToServer,
} from '../../../services/storeTransfer/storeTransferMatchProgressComplete';
import {
  buildStoreTransferFinalCompletePayload,
  syncStoreTransferFinalCompleteToServer,
} from '../../../services/storeTransfer/storeTransferMatchFinalComplete';
import {
  buildStoreTransferChatOpenPayload,
  ensureStoreTransferMatchTradeRoomFromPayload,
} from '../../../services/storeTransfer/storeTransferChatPayload';
import { isActiveProgressMatchRow } from '../../../services/progress/progressMatchTabDateFilter';
import {
  isStoreTransferMatchHistoryOriginOwner,
  isStoreTransferMatchHistoryRow,
} from '../../../services/storeTransfer/storeTransferMatchHelpers';
import { getItemId } from '../utils/itemHelpers';
import {
  enqueueStoreMatchReviewInvite,
  saveStoreMatchReview,
} from '../../../services/storeTransfer/storeTransferMatchReviewStore';
import { subscribeStoreTransferListRefresh } from '../../../services/storeTransfer/storeTransferListRefresh';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import StoreMatchReviewModal from './ui/StoreMatchReviewModal';
import type { StoreMatchReviewCandidate } from './ui/StoreMatchReviewModal';

interface StorePropertyDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: any;
  listPageTitle?: string;
  userName: string;
  authUserId?: string;
  userRole?: unknown;
  isMyPost: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onOpenProgressMessage?: () => void;
  onOpenApplicantChat?: (payload: unknown) => void;
  onProgressCancelled?: (originId: string, serverOrigin?: Record<string, unknown> | null) => void;
}

const StorePropertyDetailModal: React.FC<StorePropertyDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  listPageTitle = '',
  userName,
  authUserId,
  userRole,
  isMyPost,
  onEdit,
  onDelete,
  onOpenProgressMessage,
  onOpenApplicantChat,
  onProgressCancelled,
}) => {
  const [matchRows, setMatchRows] = useState<Record<string, unknown>[]>([]);
  const [progressBusy, setProgressBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewKind, setReviewKind] = useState<'cancel' | 'progress' | 'final'>('cancel');
  const [reviewTargetRow, setReviewTargetRow] = useState<Record<string, unknown> | null>(null);
  const [reviewCandidates, setReviewCandidates] = useState<StoreMatchReviewCandidate[] | undefined>(
    undefined,
  );

  const viewer = useMemo(
    () => ({ userName: userName || '', authUserId }),
    [userName, authUserId],
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const cached = peekStoreTransferMatchHistoriesForMatchTab();
    if (cached?.length) {
      setMatchRows(prepareStoreTransferMatchTabRows(cached));
    }
    void fetchStoreTransferMatchHistories()
      .then((rows) => {
        if (!cancelled) setMatchRows(prepareStoreTransferMatchTabRows(rows));
      })
      .catch((e) => console.error('[StorePropertyDetail] match load failed', e));
    const unsub = subscribeStoreTransferListRefresh(() => {
      void fetchStoreTransferMatchHistories({ bustLiveCache: true })
        .then((rows) => {
          if (!cancelled) setMatchRows(prepareStoreTransferMatchTabRows(rows));
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [isOpen, item?.id]);

  const listingId = useMemo(() => resolveStoreTransferListingId(item), [item]);

  const myProgressRow = useMemo(
    () => findApplicantStoreTransferProgressRow(matchRows, listingId, viewer),
    [matchRows, listingId, viewer],
  );

  const inProgressCount = useMemo(
    () => countActiveStoreTransferProgressForListing(matchRows, listingId),
    [matchRows, listingId],
  );

  const reloadMatches = useCallback(async () => {
    const rows = await fetchStoreTransferMatchHistories({ bustLiveCache: true });
    setMatchRows(prepareStoreTransferMatchTabRows(rows));
  }, []);

  const openChatForRow = useCallback(
    (matchRow: Record<string, unknown>) => {
      const payload = buildStoreTransferChatOpenPayload({
        matchRow,
        originRow: item as Record<string, unknown>,
        allItems: matchRows,
        userName: userName || '',
        authUserId,
        userRole: userRole ? String(userRole) : undefined,
      });
      if (!payload) {
        showAppAlert('채팅을 열 수 없습니다.');
        return;
      }
      try {
        ensureStoreTransferMatchTradeRoomFromPayload(payload);
      } catch (e) {
        console.warn('[StorePropertyDetail] ensure chat room failed', e);
      }
      if (onOpenApplicantChat) {
        onOpenApplicantChat(payload);
        return;
      }
      onOpenProgressMessage?.();
    },
    [item, matchRows, userName, authUserId, userRole, onOpenApplicantChat, onOpenProgressMessage],
  );

  const listActiveProgressRows = useCallback(() => {
    return matchRows.filter((row) => {
      if (!isStoreTransferMatchHistoryRow(row)) return false;
      if (String((row as { matchOriginId?: string }).matchOriginId || '').trim() !== listingId) {
        return false;
      }
      return isActiveProgressMatchRow(row);
    });
  }, [matchRows, listingId]);

  const resolveCounterpart = useCallback(
    (matchRow: Record<string, unknown>, asOwner: boolean) => {
      if (asOwner) {
        return {
          loginId: String(
            (matchRow as { matchRequesterUserId?: string }).matchRequesterUserId || '',
          ).trim(),
          displayName:
            String((matchRow as { matchRequesterName?: string }).matchRequesterName || '').trim() ||
            '신청자',
          role: 'applicant' as const,
        };
      }
      return {
        loginId: String(
          (matchRow as { matchOriginAuthorUserId?: string }).matchOriginAuthorUserId ||
            (item as { authorUserId?: string })?.authorUserId ||
            '',
        ).trim(),
        displayName:
          String(
            (matchRow as { matchOriginAuthorName?: string }).matchOriginAuthorName ||
              (item as { name?: string })?.name ||
              '',
          ).trim() || '등록자',
        role: 'owner' as const,
      };
    },
    [item],
  );

  const persistReviewAndInvite = useCallback(
    (opts: {
      matchRow: Record<string, unknown>;
      kind: 'cancel' | 'progress' | 'final';
      rating: number;
      comment: string;
      asOwner: boolean;
      subjectLoginId?: string;
      subjectDisplayName?: string;
    }) => {
      const viewerLid = String(authUserId || '').trim();
      const counterpart = resolveCounterpart(opts.matchRow, opts.asOwner);
      const subjectLoginId = opts.subjectLoginId || counterpart.loginId;
      const subjectDisplayName = opts.subjectDisplayName || counterpart.displayName;
      if (viewerLid) {
        saveStoreMatchReview({
          matchHistoryId: String(getItemId(opts.matchRow)).trim(),
          reviewerLoginId: viewerLid,
          reviewerRole: opts.asOwner ? 'owner' : 'applicant',
          subjectLoginId,
          subjectDisplayName,
          rating: opts.rating,
          comment: opts.comment,
          kind: opts.kind,
        });
      }
      if (subjectLoginId && viewerLid) {
        enqueueStoreMatchReviewInvite({
          matchHistoryId: String(getItemId(opts.matchRow)).trim(),
          inviteeLoginId: subjectLoginId,
          inviteeRole: counterpart.role,
          subjectLoginId: viewerLid,
          subjectDisplayName: String(userName || '').trim() || '상대방',
          kind: opts.kind,
        });
      }
    },
    [authUserId, resolveCounterpart, userName],
  );

  const handleApplicantStartProgress = useCallback(async () => {
    if (isMyPost || progressBusy) return;
    if (myProgressRow) return;
    if (
      isStoreTransferMatchHistoryOriginOwner(
        { matchOriginId: listingId, matchOriginAuthorName: item?.name },
        [item as Record<string, unknown>],
        viewer,
      )
    ) {
      showAppAlert('본인 등록 부동산에는 신청할 수 없습니다.');
      return;
    }
    setProgressBusy(true);
    try {
      const local = buildStoreTransferMatchConfirmPayload(item as Record<string, unknown>, {
        userName: userName || '',
        authUserId,
        userRole: userRole as any,
      });
      const server = await syncStoreTransferMatchConfirmToServer(local);
      mergeStoreTransferMatchConfirmServerResponse(local, server);
      await reloadMatches();
      showAppAlert('부동산 진행을 시작했습니다. 메세지에서 1:1 채팅이 가능합니다.');
    } catch (e) {
      const status = Number((e as { status?: number })?.status ?? 0);
      if (status === 409) {
        showAppAlert('이미 진행 중인 건이 있습니다.');
        await reloadMatches();
      } else {
        console.error('[StorePropertyDetail] start progress failed', e);
        showAppAlert('진행 시작에 실패했습니다.');
      }
    } finally {
      setProgressBusy(false);
    }
  }, [
    isMyPost,
    progressBusy,
    myProgressRow,
    item,
    userName,
    authUserId,
    userRole,
    listingId,
    viewer,
    reloadMatches,
  ]);

  const openCancelReview = useCallback((matchRow: Record<string, unknown> | null) => {
    if (!matchRow) {
      showAppAlert('취소할 진행 건이 없습니다.');
      return;
    }
    setReviewKind('cancel');
    setReviewTargetRow(matchRow);
    setReviewCandidates(undefined);
    setReviewOpen(true);
  }, []);

  const handleOwnerCancel = useCallback(() => {
    const activeRows = listActiveProgressRows();
    if (activeRows.length === 0) {
      showAppAlert('취소할 진행 건이 없습니다.');
      return;
    }
    if (activeRows.length > 1) {
      showAppAlert('진행 중인 건이 여러 건입니다. 진행 탭에서 선택해 주세요.');
      return;
    }
    openCancelReview(activeRows[0] ?? null);
  }, [listActiveProgressRows, openCancelReview]);

  const handleOwnerMessage = useCallback(() => {
    const activeRows = listActiveProgressRows();
    if (activeRows.length === 0) {
      showAppAlert('메시지할 진행 건이 없습니다.');
      return;
    }
    if (activeRows.length > 1) {
      onOpenProgressMessage?.();
      return;
    }
    openChatForRow(activeRows[0] as Record<string, unknown>);
  }, [listActiveProgressRows, openChatForRow, onOpenProgressMessage]);

  const handleOwnerProgressComplete = useCallback(() => {
    const activeRows = listActiveProgressRows();
    if (activeRows.length === 0) {
      showAppAlert('완료할 진행 건이 없습니다.');
      return;
    }
    if (activeRows.length > 1) {
      showAppAlert('진행 중인 건이 여러 건입니다. 진행 탭에서 선택하거나 최종완료를 이용해 주세요.');
      return;
    }
    setReviewKind('progress');
    setReviewTargetRow(activeRows[0] ?? null);
    setReviewCandidates(undefined);
    setReviewOpen(true);
  }, [listActiveProgressRows]);

  const handleOwnerFinalComplete = useCallback(() => {
    const activeRows = listActiveProgressRows();
    if (activeRows.length === 0) {
      showAppAlert('최종완료할 진행 건이 없습니다.');
      return;
    }
    const candidates: StoreMatchReviewCandidate[] = activeRows.map((row) => {
      const cp = resolveCounterpart(row, true);
      return {
        matchHistoryId: String(getItemId(row)).trim(),
        displayName: cp.displayName,
        subjectLoginId: cp.loginId,
        subtitle: '부동산 진행 중',
      };
    });
    setReviewKind('final');
    setReviewTargetRow(activeRows[0] ?? null);
    setReviewCandidates(candidates);
    setReviewOpen(true);
  }, [listActiveProgressRows, resolveCounterpart]);

  const handleReviewConfirm = useCallback(
    async (value: {
      rating: number;
      comment: string;
      matchHistoryId?: string;
      subjectLoginId?: string;
      subjectDisplayName?: string;
    }) => {
      if (progressBusy) return;
      setProgressBusy(true);
      try {
        if (reviewKind === 'cancel') {
          const matchRow = reviewTargetRow;
          if (!matchRow) throw new Error('NO_TARGET');
          persistReviewAndInvite({
            matchRow,
            kind: 'cancel',
            rating: value.rating,
            comment: value.comment,
            asOwner: isMyPost,
          });
          const payload = buildStoreTransferMatchCancelPayload(
            matchRow,
            item as Record<string, unknown>,
            matchRows,
          );
          const server = await syncStoreTransferMatchCancelToServer(payload);
          onProgressCancelled?.(payload.originId, server.origin ?? payload.originPatch);
          await reloadMatches();
          setReviewOpen(false);
          showAppAlert('진행을 취소했습니다. 등록 글은 유지됩니다.');
          return;
        }

        if (reviewKind === 'progress') {
          const matchRow = reviewTargetRow;
          if (!matchRow) throw new Error('NO_TARGET');
          persistReviewAndInvite({
            matchRow,
            kind: 'progress',
            rating: value.rating,
            comment: value.comment,
            asOwner: true,
          });
          const payload = buildStoreTransferProgressCompletePayload(matchRow);
          await syncStoreTransferProgressCompleteToServer(payload);
          await reloadMatches();
          setReviewOpen(false);
          showAppAlert('이 진행 건을 완료했습니다.');
          return;
        }

        if (reviewKind === 'final') {
          const selectedId = String(value.matchHistoryId || '').trim();
          const matchRow =
            matchRows.find((r) => String(getItemId(r)).trim() === selectedId) ||
            reviewTargetRow;
          if (!matchRow) throw new Error('NO_TARGET');
          persistReviewAndInvite({
            matchRow,
            kind: 'final',
            rating: value.rating,
            comment: value.comment,
            asOwner: true,
            subjectLoginId: value.subjectLoginId,
            subjectDisplayName: value.subjectDisplayName,
          });
          const payload = buildStoreTransferFinalCompletePayload(
            matchRow,
            item as Record<string, unknown>,
            matchRows,
          );
          await syncStoreTransferFinalCompleteToServer(payload);
          await reloadMatches();
          setReviewOpen(false);
          showAppAlert('최종완료 처리했습니다. 다른 진행 건은 타완료로 표시됩니다.');
        }
      } catch (e) {
        console.error('[StorePropertyDetail] review action failed', e);
        showAppAlert('처리에 실패했습니다. 다시 시도해 주세요.');
      } finally {
        setProgressBusy(false);
      }
    },
    [
      progressBusy,
      reviewKind,
      reviewTargetRow,
      persistReviewAndInvite,
      isMyPost,
      item,
      matchRows,
      onProgressCancelled,
      reloadMatches,
    ],
  );
  const detail = useMemo(() => {
    if (!item) return null;
    const listingTitle = resolveStoreListingTitle(item);
    const sellerName = resolveStoreListingSellerName(item);
    const imageUrl = appendDetailModalImageParams(resolveStorePropertyListingImage(item));
    const memberNo = resolveStoreListingMemberNoDisplay(item);
    const memberNoKind = resolveStoreListingMemberKind(item);
    const receiptNo = resolveStoreListingReceiptNo(item);
    const addressShort = formatStoreListingAddressSidoSigungu(item) || undefined;
    const mapAddress = resolveStorePropertyListingMapAddress(item) || undefined;
    const rating = parseJobListingRating(item);
    const contractType = String(item.storeContractType || item.storeLeaseType || '').trim();
    const gas = String(
      item.storeGasType || item.store_gas_type || item.fuelType || item.fuel_type || '',
    ).trim();
    const areaPyeong = item.storeAreaPyeong;
    const contractAmounts = buildStoreListingContractAmounts(item);
    const adStart = formatPropertyListingDateLabel(getPropertyListingStartIso(item));
    const adEnd = formatPropertyListingDateLabel(getPropertyListingEndIso(item));
    const extraPhotos = Array.isArray(item.storeExtraPhotos)
      ? (item.storeExtraPhotos as string[]).filter(Boolean).slice(0, 5)
      : [];
    const extraNotes = Array.isArray(item.storeExtraPhotoNotes)
      ? (item.storeExtraPhotoNotes as string[])
      : [];
    const description = String(
      item.storeDeliveryNote ||
        item.store_delivery_note ||
        item.message ||
        item.comment ||
        '',
    ).trim();
    const mainPhotoNote = String(item.mainPhotoNote || '').trim();

    return {
      listingTitle,
      sellerName,
      imageUrl,
      memberNo,
      memberNoKind,
      receiptNo,
      addressShort,
      mapAddress,
      rating,
      contractType,
      gas,
      areaPyeong,
      contractAmounts,
      adStart,
      adEnd,
      extraPhotos,
      extraNotes,
      description,
      mainPhotoNote,
      isUrgent: !!item.isUrgent,
    };
  }, [item]);

  if (!isOpen || !item || !detail) return null;

  const detailTitle =
    listPageTitle === '부동산' ||
    listPageTitle === '매장 양도양수' ||
    listPageTitle === '상점승계'
      ? '부동산 상세'
      : '점포임대 상세';

  const isStoreTransferDetail = detailTitle === '부동산 상세';
  const displayTitle = detail.listingTitle || detail.sellerName || '제목 없음';
  const showSellerLine = !!(detail.listingTitle && detail.sellerName);
  const showAdPeriod = detail.adStart !== '-' || detail.adEnd !== '-';
  const highlightProgress = isStoreTransferDetail && inProgressCount >= 1;
  const hasMyProgress = !!myProgressRow;
  const hasFooterDock = isMyPost || isStoreTransferDetail;
  const scrollClass = hasFooterDock
    ? `${MOBILE_TRADE_DETAIL_BODY_SCROLL_CLASS} w-full min-w-0 max-w-full flex-1`
    : `${MOBILE_TRADE_DETAIL_SCROLL_CLASS} w-full min-w-0 max-w-full flex-1`;

  return (
    <div className={MOBILE_TRADE_DETAIL_OVERLAY_CLASS} role="dialog" aria-modal="true" aria-label={detailTitle}>
      <StoreDetailTitleBar title={detailTitle} onBack={onClose} />

      <div className={scrollClass}>
        <div className={STORE_DETAIL_CARD_STACK}>
          <StoreListingCardShell highlightProgress={highlightProgress}>
            <StoreListingCardHeader
              imageUrl={detail.imageUrl}
              rawImageUrl
              displayTitle={displayTitle}
              sellerName={detail.sellerName}
              showSellerLine={showSellerLine}
              memberNo={detail.memberNo}
              memberNoKind={detail.memberNoKind}
              receiptNo={detail.receiptNo}
              rating={detail.rating}
              fuelType={detail.gas}
              areaPyeong={detail.areaPyeong}
              contractType={detail.contractType}
              showUrgent={detail.isUrgent}
              addressShort={detail.addressShort}
              size="detail"
            />

            <StoreContractAmountPanel
              amounts={detail.contractAmounts}
              size="detail"
              className="mt-3 w-full min-w-0 max-w-full"
            />
          </StoreListingCardShell>

          {showAdPeriod ? (
            <div className={STORE_REG_SECTION_SHELL}>
              <div className={STORE_REG_SECTION_SUBHEAD}>
                <span className={STORE_REG_SECTION_NUM}>8</span>
                <span className={STORE_REG_SECTION_TITLE}>등록 기간</span>
              </div>
              <div className={STORE_REG_SECTION_BODY}>
                <p className="text-[13px] font-semibold text-white/90 tabular-nums">
                  {detail.adStart} ~ {detail.adEnd}
                </p>
              </div>
            </div>
          ) : null}

          {detail.mainPhotoNote ? (
            <div className={STORE_REG_SECTION_SHELL}>
              <div className={STORE_REG_SECTION_SUBHEAD}>
                <span className={STORE_REG_SECTION_TITLE}>대표사진 설명</span>
              </div>
              <div className={STORE_REG_SECTION_BODY}>
                <p className="text-[13px] leading-relaxed text-white/88 whitespace-pre-wrap break-words">
                  {detail.mainPhotoNote}
                </p>
              </div>
            </div>
          ) : null}

          <StoreExtraPhotoDetailSections photos={detail.extraPhotos} notes={detail.extraNotes} />

          {detail.description ? (
            <div className={STORE_REG_SECTION_SHELL}>
              <div className={STORE_REG_SECTION_SUBHEAD}>
                <span className={STORE_REG_SECTION_NUM}>7</span>
                <span className={`${STORE_REG_SECTION_TITLE} text-yellow-300/95`}>
                  {isStoreTransferDetail ? '부동산 내용' : '점포임대 내용'}
                </span>
              </div>
              <div className={STORE_REG_SECTION_BODY}>
                <p className="text-[13px] leading-relaxed text-white/88 whitespace-pre-wrap break-words">
                  {detail.description}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <TradeListingDetailMap
          address={detail.mapAddress || ''}
          item={item}
          chrome="listingDetail"
        />
      </div>

      {hasFooterDock ? (
        <MobileListingDetailFooterDock>
          {isStoreTransferDetail && isMyPost ? (
            <StorePropertyDetailActionFooter
              inProgressCount={inProgressCount}
              onOpenMessage={handleOwnerMessage}
              onCancelTransfer={handleOwnerCancel}
              onCompleteTransfer={handleOwnerProgressComplete}
              onFinalComplete={handleOwnerFinalComplete}
            />
          ) : null}

          {isStoreTransferDetail && !isMyPost ? (
            <StorePropertyDetailApplicantFooter
              hasMyProgress={hasMyProgress}
              progressBusy={progressBusy}
              onClose={onClose}
              onStartProgress={() => void handleApplicantStartProgress()}
              onCancelTransfer={() => openCancelReview(myProgressRow)}
              onOpenMessage={() => myProgressRow && openChatForRow(myProgressRow)}
            />
          ) : null}

          {isMyPost ? (
            <TradeListingDetailOwnerFooter
              embedded
              onClose={onClose}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ) : null}
        </MobileListingDetailFooterDock>
      ) : null}

      <StoreMatchReviewModal
        open={reviewOpen}
        title={
          reviewKind === 'cancel'
            ? '진행취소 · 리뷰 작성'
            : reviewKind === 'final'
              ? '최종완료 · 리뷰 작성'
              : '진행완료 · 리뷰 작성'
        }
        kind={reviewKind}
        subjectDisplayName={
          reviewTargetRow
            ? resolveCounterpart(reviewTargetRow, isMyPost).displayName
            : '상대방'
        }
        candidates={reviewKind === 'final' ? reviewCandidates : undefined}
        confirmLabel={
          reviewKind === 'cancel'
            ? '리뷰 등록 후 진행취소'
            : reviewKind === 'final'
              ? '리뷰 등록 후 최종완료'
              : '리뷰 등록 후 진행완료'
        }
        pending={progressBusy}
        onClose={() => {
          if (!progressBusy) setReviewOpen(false);
        }}
        onConfirm={(v) => void handleReviewConfirm(v)}
      />
    </div>
  );
};

export default StorePropertyDetailModal;
