/**
 * 구직매칭 ???�용 매칭?�청?�인 ??RecruitMatchHistoryDetailModal �?분리(구직�?.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, ChevronDown, MessageSquare, X } from 'lucide-react';
import JobLocationMap from '../../common/map/JobLocationMap';
import GujikDetailStyleListingCard from '../ui/GujikDetailStyleListingCard';
import GujikMatchCountdownStrip from '../ui/GujikMatchCountdownStrip';
import GujikMatchAppointmentCountdownLine from '../ui/GujikMatchAppointmentCountdownLine';
import GujikMatchReviewPanel from '../ui/GujikMatchReviewPanel';
import GujikProgressTimeline from '../ui/GujikProgressTimeline';
import GujikInterviewScheduleModal, {
  type GujikInterviewScheduleValue,
} from './GujikInterviewScheduleModal';
import { RECRUIT_MATCH_HISTORY_CARD_SHELL } from '../ui/gujikMatchHistoryCardShell';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../constants/mapUi';
import { MOBILE_CONTENT_HORIZONTAL_PAD, MOBILE_BOTTOM_ACTION_GRID, MOBILE_GLASS_BTN, MOBILE_GLASS_BTN_COL, MOBILE_GLASS_BTN_EMERALD, MOBILE_GLASS_BTN_ROSE_COL, MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS, MOBILE_MATCH_PROGRESS_FOOTER_PANEL_CLASS } from '../../mobile/constants/mobileContentLayout';
import { MobileListingDetailFooterDock } from '../../mobile/common/MobileListingDetailFooterDock';
import { getMobileMatchHistoryDetailPollMs } from '../../../constants/mobileTiming';
import { isRealtimePushEnabled } from '../../../services/api/apiConfig';
import { isRealtimeSseConnected } from '../../../services/realtime/realtimeConnection';
import { useVisibilityAwareInterval } from '../../../hooks/useVisibilityAwareInterval';
import { useAuth } from '../../../context/AuthContext';
import { readCurrentLoginId } from './../../../services/gujik/gujikPlatform';
import {
  isRecruitMatchApplicantAcked,
  isRecruitMatchOwnerScheduled,
  isRecruitMatchFullyComplete,
  isRecruitMatchCancelDisabled,
  resolveRecruitProgressStep,
} from '../../../services/gujik/gujikMatchProgressStatus';
import { isGujikMatchReviewWindowOpen } from '../../../services/gujik/gujikMatchAppointment';
import { subscribeGujikMhSync } from '../../../services/gujik/gujikMhSync';
import { getItemId } from '../../mobile/utils/itemHelpers';
import { showAppConfirm } from '../../../services/ui/appAlertStore';
import {
  buildGujikMatchDetailMapProps,
  buildGujikOriginListingCardForMatchDetail,
  buildGujikOwnerMatchDetailListingCard,
  findOriginListing,
  gujikMhPairRowIds,
  resolveGujikMatchViewerParticipantRole,
  resolveGujikMhSyncPatchForRow,
  resolveRecruitMhApplicantSnapshot,
} from '../../../services/gujik/matchDetail/gujikMatchDetailFacade';
import { resolveGujikMatchDetailPageTitle } from '../../../services/gujik/gujikUiCanonical';
import {
  fetchMemberSignupAddressBundle,
  type MemberSignupAddressBundle,
} from '../../../services/gujik/gujikListingAddresses';
import { gujikApi } from '../../../services/gujik/gujikApi';
import { GUJIK_PAGE_ACCENT } from '../gujikPageAccent';

export type GujikMatchHistoryDetailModalProps = {
  isOpen: boolean;
  matchRow: Record<string, unknown> | null;
  originRow?: Record<string, unknown> | null;
  allItems?: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string | null;
  onClose: () => void;
  onCancelMatch?: () => void;
  onMatchExpire?: (row: Record<string, unknown>) => void;
  onApplicantMatchAck?: (row: Record<string, unknown>) => boolean | Promise<boolean>;
  onOwnerMatchSchedule?: (
    row: Record<string, unknown>,
    schedule: GujikInterviewScheduleValue,
  ) => boolean | Promise<boolean>;
  onOwnerMatchReviewConfirm?: (row: Record<string, unknown>) => boolean | Promise<boolean>;
  onOwnerMatchFinalize?: (row: Record<string, unknown>) => boolean | Promise<boolean>;
  onPollRefresh?: (opts?: { bustLiveCache?: boolean }) => void;
  onOpenMatchChat?: () => void;
};

const GujikMatchHistoryDetailModal: React.FC<GujikMatchHistoryDetailModalProps> = ({
  isOpen,
  matchRow,
  originRow,
  allItems = [],
  userName,
  authUserId,
  userRole,
  onClose,
  onCancelMatch,
  onMatchExpire,
  onApplicantMatchAck,
  onOwnerMatchSchedule,
  onOwnerMatchReviewConfirm,
  onOwnerMatchFinalize,
  onPollRefresh,
  onOpenMatchChat,
}) => {
  const auth = useAuth();
  const [myProfileBundle, setMyProfileBundle] = useState<MemberSignupAddressBundle | null>(null);
  const [myProfileFetchDone, setMyProfileFetchDone] = useState(false);
  const [fetchedOriginRow, setFetchedOriginRow] = useState<Record<string, unknown> | null>(null);
  const [applicantBundle, setApplicantBundle] = useState<MemberSignupAddressBundle | null>(null);
  const [applicantFetchDone, setApplicantFetchDone] = useState(false);
  const [showOwnerScheduleModal, setShowOwnerScheduleModal] = useState(false);
  const [showApplicantScheduleModal, setShowApplicantScheduleModal] = useState(false);
  const [applicantAckPending, setApplicantAckPending] = useState(false);
  const [ownerSchedulePending, setOwnerSchedulePending] = useState(false);
  const [ownerFinalizePending, setOwnerFinalizePending] = useState(false);
  const [localApplicantAckAt, setLocalApplicantAckAt] = useState('');
  const [localSyncPatch, setLocalSyncPatch] = useState<Record<string, unknown> | null>(null);
  const [bottomCollapsed, setBottomCollapsed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setLocalApplicantAckAt('');
      setLocalSyncPatch(null);
      setBottomCollapsed(false);
      setShowApplicantScheduleModal(false);
      setFetchedOriginRow(null);
      setApplicantBundle(null);
      setApplicantFetchDone(false);
      setMyProfileBundle(null);
      setMyProfileFetchDone(false);
      return;
    }
    const serverAck = String((matchRow as any)?.matchApplicantAckAt || '').trim();
    setLocalApplicantAckAt(serverAck);
    const lid = String(auth?.user?.id || readCurrentLoginId() || '').trim();
    if (!lid) {
      setMyProfileBundle(null);
      setMyProfileFetchDone(true);
      return;
    }
    setMyProfileFetchDone(false);
    void fetchMemberSignupAddressBundle(lid).then((bundle) => {
      const addr = String(bundle.address || '').trim();
      setMyProfileBundle(addr ? bundle : null);
      setMyProfileFetchDone(true);
    });
  }, [isOpen, auth?.user?.id, matchRow]);

  const onPollRefreshRef = useRef(onPollRefresh);
  onPollRefreshRef.current = onPollRefresh;

  useEffect(() => {
    if (!isOpen || !onPollRefresh) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      const hardBust = !(isRealtimePushEnabled() && isRealtimeSseConnected());
      onPollRefreshRef.current?.({ bustLiveCache: hardBust });
    };
    tick();
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isOpen]);

  useVisibilityAwareInterval(
    () => {
      if (document.visibilityState !== 'visible') return;
      const hardBust = !(isRealtimePushEnabled() && isRealtimeSseConnected());
      onPollRefreshRef.current?.({ bustLiveCache: hardBust });
    },
    getMobileMatchHistoryDetailPollMs(),
    isOpen && !!onPollRefresh,
  );

  useEffect(() => {
    if (!isOpen || !matchRow) return;
    const mid = String(getItemId(matchRow));
    const listenIds = new Set(
      gujikMhPairRowIds(mid).map((id) => String(id).trim()).filter(Boolean),
    );
    if (mid) listenIds.add(mid);
    return subscribeGujikMhSync((detail) => {
      const evtId = String(detail.matchHistoryId || (detail.matchHistory as any)?.id || '').trim();
      if (!evtId || !listenIds.has(evtId)) return;
      if (detail.cancelled) {
        setLocalSyncPatch(null);
        setLocalApplicantAckAt('');
        onClose();
        return;
      }
      const patch = resolveGujikMhSyncPatchForRow(matchRow as Record<string, unknown>, detail);
      if (patch && Object.keys(patch).length > 0) {
        setLocalSyncPatch((prev) => ({ ...(prev || {}), ...patch }));
      }
      const ack = String(
        patch?.matchApplicantAckAt ||
          patch?.matchOwnerReviewConfirmAt ||
          (detail.matchHistory as any)?.matchApplicantAckAt ||
          (detail.matchHistory as any)?.matchOwnerReviewConfirmAt ||
          (detail.ownerMatchHistory as any)?.matchApplicantAckAt ||
          (detail.ownerMatchHistory as any)?.matchOwnerReviewConfirmAt ||
          '',
      ).trim();
      if (ack) {
        setLocalApplicantAckAt(ack);
        setLocalSyncPatch((prev) => ({
          ...(prev || {}),
          ...(patch || {}),
          matchApplicantAckAt: ack,
          matchOwnerReviewConfirmAt:
            String(
              patch?.matchOwnerReviewConfirmAt ||
                (detail.matchHistory as any)?.matchOwnerReviewConfirmAt ||
                (detail.ownerMatchHistory as any)?.matchOwnerReviewConfirmAt ||
                ack,
            ).trim() || ack,
        }));
      }
    });
  }, [isOpen, matchRow, onClose]);

  const effectiveMatchRow = useMemo(() => {
    if (!matchRow) return null;
    let row = { ...matchRow, ...(localSyncPatch || {}) };
    const ack = localApplicantAckAt || String((row as any)?.matchApplicantAckAt || '').trim();
    if (ack) row = { ...row, matchApplicantAckAt: ack };
    if (isRecruitMatchFullyComplete(row)) {
      row = {
        ...row,
        matchCompletedAt:
          (row as any).matchCompletedAt || String((matchRow as any).matchCompletedAt || '').trim(),
        status: (row as any).status || (matchRow as any).status,
      };
    }
    return row;
  }, [matchRow, localApplicantAckAt, localSyncPatch]);

  const viewer = useMemo(
    () => ({ userName, authUserId, userRole }),
    [userName, authUserId, userRole],
  );
  const viewerLoginId = String(authUserId || readCurrentLoginId() || '').trim();

  const { isApplicant, isOwner } = useMemo(() => {
    if (!effectiveMatchRow) return { isApplicant: false, isOwner: false };
    return resolveGujikMatchViewerParticipantRole(
      effectiveMatchRow as Record<string, unknown>,
      allItems,
      viewer,
    );
  }, [effectiveMatchRow, allItems, viewer]);

  const applicantAcked = isRecruitMatchApplicantAcked(effectiveMatchRow);
  const ownerScheduled = isRecruitMatchOwnerScheduled(effectiveMatchRow);
  const progressStatus = useMemo(
    () => resolveRecruitProgressStep(effectiveMatchRow),
    [effectiveMatchRow],
  );
  const progressAllComplete = isRecruitMatchFullyComplete(effectiveMatchRow);
  const matchCancelDisabled = isRecruitMatchCancelDisabled(effectiveMatchRow);
  const originFromProps = (originRow as Record<string, unknown>) || null;
  const originFromPool = useMemo(() => {
    if (originFromProps || !matchRow) return null;
    const oid = String((matchRow as any).matchOriginId || '').trim();
    if (!oid) return null;
    return findOriginListing(allItems as Array<Record<string, unknown>>, oid);
  }, [originFromProps, matchRow, allItems]);
  const origin = fetchedOriginRow || originFromProps || originFromPool;

  useEffect(() => {
    if (!isOpen || !matchRow) {
      setFetchedOriginRow(null);
      return;
    }
    if (originFromProps || originFromPool) {
      setFetchedOriginRow(null);
      return;
    }
    const oid = String((matchRow as any).matchOriginId || '').trim();
    if (!oid) return;
    let cancelled = false;
    void gujikApi.fetchGujikPostingDetail(oid).then((row) => {
      if (cancelled || !row || typeof row !== 'object') return;
      setFetchedOriginRow({ ...(row as Record<string, unknown>), id: getItemId(row) || oid });
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, matchRow, originFromProps, originFromPool]);

  useEffect(() => {
    if (!isOpen || !matchRow) {
      setApplicantBundle(null);
      setApplicantFetchDone(false);
      return;
    }
    const mhSnap = resolveRecruitMhApplicantSnapshot(
      matchRow as Record<string, unknown>,
      allItems,
    );
    const reqUid = String(
      (mhSnap as any)?.matchRequesterUserId ||
        (mhSnap as any)?.matchedPartner?.userId ||
        '',
    ).trim();
    if (!reqUid) {
      setApplicantBundle(null);
      setApplicantFetchDone(true);
      return;
    }
    setApplicantFetchDone(false);
    let cancelled = false;
    void fetchMemberSignupAddressBundle(reqUid).then((bundle) => {
      if (cancelled) return;
      const fromRow = String((mhSnap as any)?.matchRequesterSignupAddress || '').trim();
      const addr = String(bundle.address || fromRow || '').trim();
      setApplicantBundle(addr ? { address: addr, geo: bundle.geo } : null);
      setApplicantFetchDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, matchRow, allItems]);
  const rowForUi = effectiveMatchRow as Record<string, unknown>;

  const headerCardItem = useMemo(() => {
    if (!rowForUi) return null;
    if (isOwner) {
      return buildGujikOwnerMatchDetailListingCard(
        rowForUi,
        (origin as Record<string, unknown>) || null,
        { matchFullyComplete: progressAllComplete, allItems },
      );
    }
    return buildGujikOriginListingCardForMatchDetail(
      rowForUi,
      (origin as Record<string, unknown>) || null,
      { matchFullyComplete: progressAllComplete },
    );
  }, [rowForUi, origin, progressAllComplete, isOwner, allItems]);

  const mapProps = useMemo(() => {
    if (!rowForUi) {
      return {
        workplaceAddress: '',
        originAddress: '',
        routeLineHidden: true,
        showMap: false,
      };
    }
    return buildGujikMatchDetailMapProps({
      mhRow: rowForUi,
      originRow: (origin as Record<string, unknown>) || null,
      allItems,
      mySignupAddress: myProfileBundle?.address || '',
      authUserId: viewerLoginId,
      isOwner,
      isApplicant,
      applicantSignupAddress: applicantBundle?.address,
      applicantSignupGeo: applicantBundle?.geo,
    });
  }, [
    rowForUi,
    origin,
    allItems,
    myProfileBundle,
    viewerLoginId,
    isOwner,
    isApplicant,
    applicantBundle,
  ]);

  const mapAddressReady = myProfileFetchDone && applicantFetchDone;

  const ownerDisplayName = useMemo(
    () =>
      String(
        (origin as any)?.name ||
          (origin as any)?.storeName ||
          (origin as any)?.companyName ||
          (matchRow as any)?.matchOriginAuthorName ||
          '\uB4F1\uB85D\uC790',
      ).trim(),
    [origin, matchRow],
  );

  const applicantDisplayName = useMemo(
    () =>
      String(
        (matchRow as any)?.matchRequesterName ||
          (matchRow as any)?.matchedPartner?.name ||
          '\uC2E0\uCCAD\uC790',
      ).trim(),
    [matchRow],
  );

  const reviewSubject = useMemo(() => {
    if (isOwner) {
      return {
        loginId: String((matchRow as any)?.matchRequesterUserId || '').trim(),
        name: applicantDisplayName,
      };
    }
    return {
      loginId: String((matchRow as any)?.matchOriginAuthorUserId || '').trim(),
      name: ownerDisplayName,
    };
  }, [isOwner, matchRow, applicantDisplayName, ownerDisplayName]);

  const scheduleInitial = useMemo(
    (): Partial<GujikInterviewScheduleValue> => ({
      matchAppointmentDate: String((rowForUi as any)?.matchAppointmentDate || ''),
      matchAppointmentWeekday: String((rowForUi as any)?.matchAppointmentWeekday || ''),
      matchAppointmentAmPm: String((rowForUi as any)?.matchAppointmentAmPm || '?�전'),
      matchAppointmentTime: String((rowForUi as any)?.matchAppointmentTime || '09:00'),
    }),
    [rowForUi],
  );

  const matchDetailPageTitle = resolveGujikMatchDetailPageTitle(
    isOwner ? 'owner' : isApplicant ? 'applicant' : null,
  );

  if (!isOpen || !effectiveMatchRow) return null;

  const matchComplete = progressAllComplete;

  type ActionBtnKind = 'confirm' | 'confirming' | 'finalize' | 'finalConfirm' | 'complete';
  const runApplicantMatchConfirm = async () => {
    if (!effectiveMatchRow || !onApplicantMatchAck || applicantAckPending) return;
    const prevAck = String((matchRow as any)?.matchApplicantAckAt || '').trim();
    const ackAt = new Date().toISOString();
    setApplicantAckPending(true);
    setLocalApplicantAckAt(ackAt);
    setLocalSyncPatch((prev) => ({
      ...(prev || {}),
      matchApplicantAckAt: ackAt,
      matchOwnerReviewConfirmAt: ackAt,
    }));
    try {
      const ok = await onApplicantMatchAck(effectiveMatchRow);
      if (!ok) {
        setLocalApplicantAckAt(prevAck);
        setLocalSyncPatch(null);
      }
    } catch {
      setLocalApplicantAckAt(prevAck);
      setLocalSyncPatch(null);
    } finally {
      setApplicantAckPending(false);
    }
  };

  const actionBtn = ((): {
    kind: ActionBtnKind;
    label: string;
    disabled: boolean;
    onClick?: () => void;
  } | null => {
    if (!(isOwner || isApplicant)) return null;
    if (matchComplete) {
      return {
        kind: 'complete',
        label: '최종?�정',
        disabled: true,
      };
    }
    if (isApplicant) {
      if (!ownerScheduled) {
        return { kind: 'confirming', label: '매칭?�인?�기중', disabled: true };
      }
      if (!applicantAcked) {
        return {
          kind: 'finalize',
          label: '매칭?�정',
          disabled: applicantAckPending,
          onClick: () => setShowApplicantScheduleModal(true),
        };
      }
      return { kind: 'confirming', label: '최종?�정?�기중', disabled: true };
    }
    if (!ownerScheduled) {
      return {
        kind: 'confirm',
        label: '매칭?�인',
        disabled: ownerSchedulePending,
        onClick: () => setShowOwnerScheduleModal(true),
      };
    }
    if (!applicantAcked) {
      return { kind: 'confirming', label: '매칭?�정?�기중', disabled: true };
    }
    return {
      kind: 'finalConfirm',
      label: '최종?�정',
      disabled: ownerFinalizePending,
      onClick: () => {
        if (!effectiveMatchRow || !onOwnerMatchFinalize) return;
        setOwnerFinalizePending(true);
        void onOwnerMatchFinalize(effectiveMatchRow).finally(() => {
          setOwnerFinalizePending(false);
        });
      },
    };
  })();

  const borderBlinkIdle =
    'cursor-not-allowed border-white/20 bg-white/[0.03] text-white/45 shadow-none';
  const borderBlinkActive =
    'border-amber-300/45 bg-amber-400/[0.1] text-amber-50';
  const finalConfirmActiveClass = `${MOBILE_GLASS_BTN} border-amber-300/45 bg-amber-400/[0.1] text-amber-50`;
  const finalConfirmDoneClass = `${MOBILE_GLASS_BTN} cursor-not-allowed border-sky-300/40 bg-sky-400/[0.08] text-sky-50`;
  const actionBtnClass = (() => {
    if (!actionBtn) return '';
    if (actionBtn.kind === 'complete') {
      return finalConfirmDoneClass;
    }
    if (actionBtn.kind === 'finalConfirm') {
      return finalConfirmActiveClass;
    }
    if (actionBtn.kind === 'confirming') {
      const compact = actionBtn.label.length > 6;
      return `${MOBILE_GLASS_BTN} px-1.5 font-bold ${compact ? 'text-[10px] leading-tight' : 'text-xs'} ${borderBlinkIdle}`;
    }
    return `${MOBILE_GLASS_BTN} ${borderBlinkActive}`;
  })();
  const pulseConfirming = !progressAllComplete && !ownerScheduled && progressStatus === '\uD655\uC778\uC911';
  const pulseFinalize =
    !progressAllComplete &&
    isApplicant &&
    ownerScheduled &&
    !applicantAcked &&
    progressStatus === '\uB9E4\uCE6D\uD655\uC815';
  const pulseFinalConfirm =
    !progressAllComplete &&
    isOwner &&
    applicantAcked &&
    progressStatus === '\uCD5C\uC885\uD655\uC815';

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#020617] animate-[fadeIn_0.22s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={`${matchDetailPageTitle}${isOwner ? ' · 등록자' : isApplicant ? ' · 신청자' : ''}`}
    >
      <div
        className={`min-h-0 flex-1 overflow-y-auto overscroll-y-contain pt-2 pb-4 ${MOBILE_CONTENT_HORIZONTAL_PAD} ${
          bottomCollapsed ? 'pb-16' : 'pb-40'
        }`}
      >
        <div className="w-full max-w-full space-y-4">
          {headerCardItem ? (
            <GujikDetailStyleListingCard
              item={headerCardItem}
              userName={userName}
              listPageAccent={GUJIK_PAGE_ACCENT}
              listingPool={allItems as ReadonlyArray<Record<string, unknown>>}
            />
          ) : null}

          <div className="ilkkun-map-frame mt-4 w-full min-w-0 overflow-hidden rounded-xl border border-white/50">
            {mapAddressReady && mapProps.showMap ? (
              <div className="ilkkun-double-frame-inner">
                <JobLocationMap
                  address={mapProps.workplaceAddress}
                  geocodeAddress={mapProps.workplaceAddress}
                  destinationCoords={mapProps.workplaceCoords}
                  originAddress={
                    !mapProps.routeLineHidden && mapProps.originAddress
                      ? mapProps.originAddress
                      : undefined
                  }
                  originCoords={
                    !mapProps.routeLineHidden && mapProps.originAddress
                      ? mapProps.originCoords
                      : undefined
                  }
                  routeLineHidden={mapProps.routeLineHidden}
                  infoBadgeLabel={mapProps.routeLineHidden ? '근무지' : '도착지'}
                  chrome="listingDetail"
                  height={ILKKUN_MAP_SLOT_HEIGHT}
                  className="relative isolate w-full min-h-[350px] min-w-0"
                />
              </div>
            ) : !mapAddressReady ? (
              <div
                className="flex items-center justify-center text-[11px] text-cyan-200/80"
                style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
              >
                지도 주소 불러오는 중…
              </div>
            ) : (
              <div
                className="flex items-center justify-center text-[11px] text-white/40"
                style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
              >
                주소가 ?�어 지?��? ?�시?????�습?�다.
              </div>
            )}
          </div>

          {!progressAllComplete ? (
            <GujikMatchCountdownStrip
              matchRow={rowForUi}
              isOwner={isOwner}
              onExpire={() => onMatchExpire?.(rowForUi)}
            />
          ) : null}

          {progressAllComplete || isRecruitMatchOwnerScheduled(rowForUi) ? (
            <GujikMatchAppointmentCountdownLine matchRow={rowForUi} />
          ) : null}

          <div className={`relative w-full min-w-0 ${RECRUIT_MATCH_HISTORY_CARD_SHELL} px-2.5 py-2.5`}>
            <GujikProgressTimeline
              currentStatus={progressStatus}
              allComplete={progressAllComplete}
              pulseFinalize={pulseFinalize}
              pulseConfirming={pulseConfirming}
              pulseFinalConfirm={pulseFinalConfirm}
              showRoleLegend
            />
          </div>

          {matchComplete &&
          (isGujikMatchReviewWindowOpen(rowForUi) || (rowForUi as any).reviewEligible) &&
          viewerLoginId ? (
            <GujikMatchReviewPanel
              matchRow={rowForUi}
              viewerRole={isOwner ? 'owner' : 'applicant'}
              viewerLoginId={viewerLoginId}
              subjectLoginId={reviewSubject.loginId}
              subjectDisplayName={reviewSubject.name}
            />
          ) : null}
        </div>
      </div>

      <MobileListingDetailFooterDock className="gap-0 !pt-0">
        <button
          type="button"
          onClick={() => setBottomCollapsed((v) => !v)}
          aria-label={bottomCollapsed ? '\uD558\uB2E8 \uBA54\uB274 \uD3BC\uCE58\uAE30' : '\uD558\uB2E8 \uBA54\uB274 \uC811\uAE30'}
          className={MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS}
        >
          <ChevronDown
            size={19}
            strokeWidth={2.5}
            className={`text-amber-200/95 transition-transform duration-300 ease-out ${
              bottomCollapsed ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden
          />
        </button>

      <div
        className={`-mt-0.5 grid w-full shrink-0 transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          bottomCollapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className={MOBILE_MATCH_PROGRESS_FOOTER_PANEL_CLASS}>
            <p
              className={`mb-2 text-center text-[10px] font-black tracking-wide ${
                isOwner ? 'text-amber-200/90' : 'text-cyan-200/90'
              }`}
            >
              {isOwner ? '기업회원' : isApplicant ? '개인회원' : ''}
            </p>
            <div className={`${MOBILE_BOTTOM_ACTION_GRID}`}>
              <div className={`${MOBILE_BOTTOM_ACTION_GRID} ${actionBtn ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  type="button"
                  onClick={() => onOpenMatchChat?.()}
                  disabled={!onOpenMatchChat}
                  className={`${MOBILE_GLASS_BTN_EMERALD} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <MessageSquare size={18} strokeWidth={2} />
                  <span>메세지</span>
                </button>

                {actionBtn ? (
                  <button
                    type="button"
                    disabled={actionBtn.disabled}
                    onClick={actionBtn.onClick}
                    className={actionBtnClass}
                  >
                    <span
                      className={`font-black tracking-wide ${
                        actionBtn.label.length > 6 ? 'text-[10px] leading-tight' : 'text-xs'
                      }`}
                    >
                      {actionBtn.label}
                    </span>
                  </button>
                ) : null}
              </div>

              <div
                className={`${MOBILE_BOTTOM_ACTION_GRID} border-t border-white/[0.06] pt-1.5 ${
                  (isApplicant || isOwner) && onCancelMatch ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {(isApplicant || isOwner) && onCancelMatch ? (
                  <button
                    type="button"
                    disabled={matchCancelDisabled}
                    onClick={() => {
                      if (matchCancelDisabled) return;
                      showAppConfirm(
                        '매칭 신청을 취소할까요?\n취소하면 신청이 철회되고 구직매칭 탭에서 제거됩니다.',
                        { onYes: () => onCancelMatch?.() },
                      );
                    }}
                    className={`${MOBILE_GLASS_BTN_ROSE_COL} disabled:cursor-not-allowed disabled:border-white/12 disabled:bg-white/[0.02] disabled:text-white/30`}
                  >
                    <Ban size={16} strokeWidth={2.2} />
                    <span>매칭취소</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onClose}
                  className={MOBILE_GLASS_BTN_COL}
                >
                  <X size={16} strokeWidth={2.2} />
                  <span>닫기</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      </MobileListingDetailFooterDock>

      <GujikInterviewScheduleModal
        key={showOwnerScheduleModal ? 'owner-schedule-open' : 'owner-schedule-closed'}
        open={showOwnerScheduleModal}
        title="면접·출근?�자"
        pending={ownerSchedulePending}
        onClose={() => setShowOwnerScheduleModal(false)}
        onConfirm={async (schedule) => {
          if (!effectiveMatchRow || !onOwnerMatchSchedule) return;
          setOwnerSchedulePending(true);
          try {
            const ok = await onOwnerMatchSchedule(effectiveMatchRow, schedule);
            if (ok) setShowOwnerScheduleModal(false);
          } finally {
            setOwnerSchedulePending(false);
          }
        }}
      />

      <GujikInterviewScheduleModal
        key={`applicant-schedule-${String((rowForUi as any)?.matchOwnerScheduleAt || '')}`}
        open={showApplicantScheduleModal}
        title="면접·출근?�자"
        readOnly
        initial={scheduleInitial}
        pending={applicantAckPending}
        onClose={() => setShowApplicantScheduleModal(false)}
        onConfirm={async () => {
          setShowApplicantScheduleModal(false);
          await runApplicantMatchConfirm();
        }}
      />
    </div>
  );
};

export default GujikMatchHistoryDetailModal;
