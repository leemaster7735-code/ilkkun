/**
 * 구인 V2 — 목록·등록·결제·삭제·매칭 확정 SSOT.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppView, UserRole } from '../../types';
import { guinApi } from '../../services/guin/guinApi';
import type { GuinMatchConfirmResult } from '../../services/guin/guinMatchConfirm';
import {
  applyGuinMatchConfirmToItems,
  mergeGuinMatchConfirmServerResponse,
  publishGuinMatchConfirmLocal,
  syncGuinMatchConfirmToServer,
} from '../../services/guin/guinMatchConfirm';
import type { GuinPostingRow } from '../../services/guin/guinTypes';
import {
  guinMatchBlockedReason,
  type GuinViewer,
} from '../../services/guin/guinRules';
import {
  buildRecruitActiveMhCountIndex,
} from '../../services/guin/guinMhRows';
import { recruitGuinCardDisplayState } from '../../services/guin/guinListCardState';
import {
  canOpenGuinMenuDetail,
  canRegisterOnGuinMenu,
} from '../../services/guin/guinMenuRules';
import { normalizeGuinPostingRow } from '../../services/guin/normalizeGuinPosting';
import { shouldShowOnGuinLiveList } from '../../services/guin/guinListingVisibility';
import {
  runGuinRegisterJob,
  stampGuinRegisterAfterHold,
  syncGuinCreateToServer,
  syncGuinUpdateToServer,
  type GuinRegisterViewer,
} from '../../services/guin/guinRegister';
import { getItemId } from '../mobile/utils/itemHelpers';
import {
  notifyGuinListRefresh,
} from '../../services/guin/guinListRefresh';
import { showAppAlert, showAppConfirm } from '../../services/ui/appAlertStore';
import {
  onRecruitRegisterPageOpenGesture,
  playRecruitRegisterSubmitMp3AfterUiCommit,
  unlockRecruitRegisterSubmitAudioForGesture,
} from '../../services/ui/playRegistrationSound';
import {
  playGuinMatchLookingMp3AfterUiCommit,
  unlockGuinMatchLookingSoundForGesture,
} from '../../services/guin/guinMatchSound';
import {
  getMenuFee,
  payFeeCharge,
  RegisterPaymentPendingError,
  recruitApplySupplyVatTotal,
  recruitMatchPaymentTitle,
  recruitRegisterPaymentTitle,
} from '../../services/guin/guinPlatform';
import {
  loadMemberProfile,
  readCurrentLoginId,
} from '../../services/guin/guinPlatform';
import { resolveBackendMediaUrl } from '../../services/api/mediaUrl';
import {
  memberSignupAddressFromProfile,
  resolveGuinListingAddress,
} from '../../services/guin/guinListingAddresses';
import { mergeGuinPostingsList } from '../../services/guin/mergeGuinPostingsList';
import {
  applyGuinOriginSyncToPostings,
  queueGuinOriginRemove,
  clearGuinOriginSyncPendingForIds,
  clearGuinOriginSyncRemovalsAbsentFromServer,
} from '../../services/guin/guinOriginSyncBridge';
import {
  markJobDeletedLocally,
} from '../../services/guin/guinDeletedJobs';
import {
  loadGuinPostingsFromSession,
  saveGuinPostingsToSession,
} from '../../services/guin/guinPostingsSession';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import {
  invalidateJobsListLiveCache,
  invalidateGuinJobsListLiveCache,
} from '../../services/guin/guinRepoAccess';
import { useAuth } from '../../context/AuthContext';
import {
  ensureRecruitMatchSession,
  handleRecruitMatchAuthError,
  promptLoginForMemberAction,
} from '../../services/auth/memberSessionGate';
import GuinPage from './GuinPage';
import GuinRegisterModal from './GuinRegisterModal';
import { useGuinOriginSyncLive } from '../../hooks/useGuinOriginSyncLive';
import { useRecruitMenuLiveListPolling } from '../../hooks/useRecruitMenuLiveListPolling';
import { useMenuRealtimeDemand } from '../../hooks/useAppRealtimeDemand';
import PointPaymentConfirmModal from '../mobile/modals/PointPaymentConfirmModal';
import GuinDetailView from './GuinDetailView';
import { GUIN_LIST_PAGE_ACCENT } from './guinPageAccent';
import { GUIN_MAINTENANCE_PURGE_RECEIPTS } from '../../services/guin/guinMaintenancePurges';
import GuinListPageFilters from './GuinListPageFilters';
import type { GuinTabId } from './guinTabNav';
import {
  applyGuinMhSyncToStatusPool,
  buildGuinListingStatusPool,
} from '../../services/guin/guinMatchHistoryPool';
import { subscribeGuinMhSync } from '../../services/guin/guinMhSync';
import { useGuinJobsLiveSync } from '../../services/guin/guinJobsLiveSync';
import { useGuinListingDetail } from '../../hooks/useGuinListingDetail';

export type GuinContainerProps = {
  userName: string;
  userRole: UserRole | null;
  authUserId?: string;
  displayLoginName: string;
  onMenuClick?: (menuTitle: string) => void;
  onOpenReviews?: (name: string) => void;
  setCurrentView: (view: AppView) => void;
  onOpenMenu: () => void;
  headerShellClassName: string;
  headerTitleClassName: string;
  headerUserClassName: string;
  stickyDetailTopBar: boolean;
  /** 구인 목록 탭 활성 — 폴링·SSE 동기화 */
  pageActive?: boolean;
  /** 매칭 확정 직후 구인매칭 탭 갱신 */
  onRecruitMatchConfirmed?: (result: GuinMatchConfirmResult) => void;
  onGuinTabChange?: (tab: GuinTabId) => void;
  onDetailOpenChange?: (open: boolean) => void;
  detailLayoutMode?: 'fullOverlay' | 'belowAppTopBar';
};

const GuinContainer: React.FC<GuinContainerProps> = ({
  userName,
  userRole,
  authUserId,
  displayLoginName,
  onMenuClick: _onMenuClick,
  onOpenReviews,
  setCurrentView,
  onOpenMenu,
  headerShellClassName,
  headerTitleClassName,
  headerUserClassName,
  stickyDetailTopBar,
  pageActive = true,
  onRecruitMatchConfirmed,
  onGuinTabChange,
  onDetailOpenChange,
  detailLayoutMode = 'fullOverlay',
}) => {
  const auth = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [addrSido, setAddrSido] = useState('전국');
  const [addrGungu, setAddrGungu] = useState('전체');
  const [postings, setPostings] = useState<GuinPostingRow[]>(() => {
    const session = loadGuinPostingsFromSession();
    return applyGuinOriginSyncToPostings(session);
  });
  const [mhStatusRows, setMhStatusRows] = useState<Record<string, unknown>[]>([]);
  const mhPoolLoaded = true;
  const [isLoading, setIsLoading] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [editing, setEditing] = useState<GuinPostingRow | null>(null);
  const [recruitMatchPaymentCtx, setRecruitMatchPaymentCtx] = useState<null | {
    job: GuinPostingRow;
  }>(null);
  const [pendingRegisterCtx, setPendingRegisterCtx] = useState<null | {
    jobData: Record<string, unknown>;
  }>(null);
  const [registerListingFeeWon, setRegisterListingFeeWon] = useState(0);
  const registerPaymentBusyRef = useRef(false);
  const recruitMatchPaymentBusyRef = useRef(false);
  /** 등록·삭제 API 진행 중 외부 refresh 가 목록을 덮어쓰지 않도록 */
  const guinMutationBusyRef = useRef(false);

  const listingStatusPool = useMemo(
    () => buildGuinListingStatusPool(postings, mhStatusRows),
    [postings, mhStatusRows],
  );

  const {
    detailItem,
    detailRecord,
    detailLoading,
    detailError,
    isDetailOpen,
    openDetail,
    closeDetail,
  } = useGuinListingDetail(postings, {
    detailListPool: listingStatusPool as GuinPostingRow[],
  });

  useEffect(() => {
    onDetailOpenChange?.(isDetailOpen);
  }, [isDetailOpen, onDetailOpenChange]);

  const mhCountIndex = useMemo(
    () => buildRecruitActiveMhCountIndex(listingStatusPool),
    [listingStatusPool],
  );

  const cardDisplayOpts = useMemo(() => ({ mhPoolLoaded }), [mhPoolLoaded]);

  const resolvedAuthUserId = String(
    authUserId || auth?.user?.id || readCurrentLoginId() || '',
  ).trim();

  const [recruitMySignupAddress, setRecruitMySignupAddress] = useState(() =>
    memberSignupAddressFromProfile(
      String(authUserId || auth?.user?.id || readCurrentLoginId() || '').trim(),
    ),
  );

  useEffect(() => {
    const lid = String(authUserId || auth?.user?.id || readCurrentLoginId() || '').trim();
    setRecruitMySignupAddress(memberSignupAddressFromProfile(lid));
  }, [authUserId, auth?.user?.id]);

  const repImageUrl = useMemo(() => {
    const loginId = String(authUserId || auth?.user?.id || readCurrentLoginId() || '').trim();
    if (!loginId) return '';
    const p = loadMemberProfile(loginId);
    const raw =
      userRole === UserRole.EMPLOYER
        ? p?.images?.storePhoto
        : p?.images?.profile;
    return resolveBackendMediaUrl(String(raw || '').trim()) || '';
  }, [authUserId, auth?.user?.id, userRole]);

  const registerViewer: GuinRegisterViewer = useMemo(
    () => ({
      userName,
      authUserId:
        authUserId || auth?.user?.id || readCurrentLoginId() || undefined,
      memberNo: auth?.user?.memberNo,
      userRole,
      repImageUrl,
    }),
    [userName, authUserId, auth?.user?.id, auth?.user?.memberNo, userRole, repImageUrl],
  );

  const viewer: GuinViewer = {
    userName,
    authUserId: resolvedAuthUserId || undefined,
    userRole,
  };

  const recruitMenuViewer = useMemo(
    () => ({
      userName,
      authUserId: authUserId || auth?.user?.id,
      role: userRole ?? undefined,
    }),
    [userName, authUserId, auth?.user?.id, userRole],
  );

  const filteredPostings = useMemo(() => {
    let list = postings;
    if (selectedCategory !== 'all') {
      list = list.filter(
        (p) => String((p as any).category || '').trim() === selectedCategory,
      );
    }
    if (addrSido !== '전국') {
      list = list.filter((p) => {
        const addr =
          resolveGuinListingAddress(p as Record<string, unknown>) ||
          String((p as any).address || '').trim();
        if (!addr.includes(addrSido)) return false;
        if (addrGungu !== '전체' && !addr.includes(addrGungu)) return false;
        return true;
      });
    }
    return list
      .filter((p) => shouldShowOnGuinLiveList(p as Record<string, unknown>))
      .map((p) => {
        const { status, isMatching } = recruitGuinCardDisplayState(
          p as Record<string, unknown>,
          listingStatusPool,
          mhCountIndex,
          cardDisplayOpts,
        );
        return normalizeGuinPostingRow({
          ...p,
          status,
          isMatching,
        } as GuinPostingRow);
      });
  }, [
    postings,
    selectedCategory,
    addrSido,
    addrGungu,
    listingStatusPool,
    mhCountIndex,
    cardDisplayOpts,
  ]);

  const loadGuinPostings = useCallback(
    async (opts?: {
      silent?: boolean;
      bustLiveCache?: boolean;
      force?: boolean;
    }) => {
      const silent = opts?.silent !== false;
      if (!silent) setIsLoading(true);
      try {
        const force = opts?.force === true;
        const list = await guinApi.fetchGuinPostings({
          clearOfflineCache: force || opts?.bustLiveCache === true,
          bustLiveCache: force || opts?.bustLiveCache === true,
        });
        clearGuinOriginSyncPendingForIds(list);
        if (force || opts?.bustLiveCache === true) {
          clearGuinOriginSyncRemovalsAbsentFromServer(list);
        }
        setPostings((prev) =>
          applyGuinOriginSyncToPostings(mergeGuinPostingsList(prev, list)),
        );
      } catch (e) {
        console.warn('[GuinContainer] 목록 로드 실패', e);
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [],
  );

  const applyRemovedJobIds = useCallback(
    (jobId: string, originId?: string) => {
      const ids = [jobId, originId].filter(Boolean) as string[];
      if (!ids.length) return;
      for (const id of ids) {
        markJobDeletedLocally(id);
        queueGuinOriginRemove(id);
      }
      setPostings((prev) =>
        applyGuinOriginSyncToPostings(
          prev.filter((p) => !ids.includes(String(getItemId(p)))),
        ),
      );
      if (detailItem && ids.includes(String(getItemId(detailItem)))) {
        closeDetail();
      }
      invalidateGuinJobsListLiveCache();
      queueMicrotask(() => {
        void loadGuinPostings({ silent: true, bustLiveCache: true, force: true });
      });
    },
    [loadGuinPostings, detailItem, closeDetail],
  );

  const scheduleGuinListRefreshAfterServerOk = useCallback(() => {
    invalidateJobsListLiveCache('구인');
    invalidateGuinJobsListLiveCache();
    queueMicrotask(() => {
      void loadGuinPostings({ silent: true, bustLiveCache: true, force: true });
    });
  }, [loadGuinPostings]);

  /** 목록 카드 상태 — GET /api/guin 의 recruitCurrent/isMatching (DB). MH 전체 조회 없음. */
  useEffect(() => {
    return subscribeGuinMhSync((detail) => {
      setMhStatusRows((prev) => applyGuinMhSyncToStatusPool(prev, detail));
    });
  }, []);

  /** 웹 새 빌드 1회 — 오프라인 목록 캐시만 비움 (로드는 폴링 훅) */
  useEffect(() => {
    if (!pageActive || safeCapacitorIsNativeAppShell()) return;
    try {
      const build = String(
        (window as unknown as { __ILKKUN_BUILD__?: string }).__ILKKUN_BUILD__ || '',
      ).trim();
      const bootKey = 'ilkkun_guin_web_force_build';
      if (build && sessionStorage.getItem(bootKey) !== build) {
        sessionStorage.setItem(bootKey, build);
        guinApi.clearOfflineCache();
      }
    } catch {
      /* ignore */
    }
  }, [pageActive]);

  const menuRealtimeDemand = useMenuRealtimeDemand('guin');

  useRecruitMenuLiveListPolling(
    pageActive,
    loadGuinPostings,
    () => !guinMutationBusyRef.current,
    {
      hasWarmCache: () => loadGuinPostingsFromSession().length > 0,
      realtimeDemand: menuRealtimeDemand,
    },
  );

  useGuinJobsLiveSync({
    pageTitle: '구인',
    enabled: pageActive,
    onRemoveIds: (ids) => {
      const first = ids[0];
      if (first) applyRemovedJobIds(first, ids[1]);
    },
    onRefresh: (opts) => {
      if (guinMutationBusyRef.current) return;
      if (opts?.bustLiveCache) invalidateGuinJobsListLiveCache();
      void loadGuinPostings({
        silent: true,
        bustLiveCache: opts?.bustLiveCache ?? true,
        force: opts?.bustLiveCache ?? true,
      });
    },
  });

  useEffect(() => {
    saveGuinPostingsToSession(
      postings.filter((p) => shouldShowOnGuinLiveList(p as Record<string, unknown>)),
    );
  }, [postings]);

  /** 운영 접수번호 — 로컬 blocklist·회원 Bearer purge 시 403·콘솔 스팸 방지 */
  useEffect(() => {
    for (const receipt of GUIN_MAINTENANCE_PURGE_RECEIPTS) {
      void guinApi.purgeGuinByListingReceipt(receipt, { server: false });
    }
  }, []);

  /** 매칭 확정·취소 SSE/동기 이벤트 — 열린 구인 목록에 구인중/매칭중 즉시 반영 */
  useGuinOriginSyncLive(applyGuinOriginSyncToPostings, setPostings, pageActive);

  const canRegister =
    canRegisterOnGuinMenu(userRole) || userRole === UserRole.SUPER_ADMIN;

  const openRegisterModal = () => {
    if (
      !promptLoginForMemberAction(
        Boolean(auth?.isAuthenticated),
        auth.logout,
        setCurrentView,
        '로그인 후 구인 등록을 이용해 주세요.',
      )
    ) {
      return;
    }
    setEditing(null);
    setShowRegister(true);
    onRecruitRegisterPageOpenGesture(true);
  };

  const applyRegisterResult = async (
    result: Awaited<ReturnType<typeof runGuinRegisterJob>>,
  ) => {
    if (result.kind === 'payment_gate') {
      setRegisterListingFeeWon(result.supplyWon);
      setPendingRegisterCtx({ jobData: result.jobData });
      return;
    }
    if (result.kind === 'updated') {
      setShowRegister(false);
      setEditing(null);
      guinMutationBusyRef.current = true;
      try {
        const sync = await syncGuinUpdateToServer(result.row);
        if (!sync.ok) {
          showAppAlert('수정 저장에 실패했습니다. 다시 시도해 주세요.');
          return;
        }
        const row = normalizeGuinPostingRow(result.row);
        setPostings((prev) =>
          prev.map((p) =>
            String(getItemId(p)) === String(getItemId(row)) ? row : p,
          ),
        );
        showAppAlert('수정 되었습니다.');
        scheduleGuinListRefreshAfterServerOk();
      } finally {
        guinMutationBusyRef.current = false;
      }
      return;
    }
    if (result.kind === 'created') {
      const stamped = normalizeGuinPostingRow({
        ...result.row,
        _localUpdatedAt: Date.now(),
        _guinLocalPending: true,
      } as GuinPostingRow);
      const localId = result.localId;
      guinMutationBusyRef.current = true;
      try {
        const sync = await syncGuinCreateToServer(stamped, localId);
        if (!sync.ok) {
          showAppAlert('등록에 실패했습니다. 결제 후 다시 시도해 주세요.');
          return;
        }
        const serverRow = normalizeGuinPostingRow({
          ...sync.row,
          _localUpdatedAt: Date.now(),
          /** 서버 GET 이 아직 안 내려와도 merge 가 버리지 않도록 — 목록에 보이면 prune */
          _guinLocalPending: true,
        } as GuinPostingRow);
        setShowRegister(false);
        setEditing(null);
        setPostings((prev) => {
          const sid = String(sync.serverId);
          const next = [
            serverRow,
            ...prev.filter(
              (p) =>
                String(getItemId(p)) !== localId && String(getItemId(p)) !== sid,
            ),
          ];
          if (safeCapacitorIsNativeAppShell()) {
            saveGuinPostingsToSession(next);
          }
          return next;
        });
        notifyGuinListRefresh('구인');
        if (!editing) playRecruitRegisterSubmitMp3AfterUiCommit();
        showAppAlert('등록 되었습니다.');
        scheduleGuinListRefreshAfterServerOk();
      } finally {
        guinMutationBusyRef.current = false;
      }
    }
  };

  const handleRegisterJob = async (jobData: Record<string, unknown>) => {
    let result!: Awaited<ReturnType<typeof runGuinRegisterJob>>;
    try {
      const jobId = String(getItemId(jobData) || '').trim();
      const existing =
        editing ??
        (jobId
          ? postings.find((p) => String(getItemId(p)) === jobId) ?? null
          : null);
      result = await runGuinRegisterJob(jobData, registerViewer, existing);
      await applyRegisterResult(result);
    } catch (e) {
      if (e instanceof Error && e.message === 'INSUFFICIENT_POINTS') return;
      console.error('[GuinContainer] 등록 실패', e);
      return;
    }
    /**
     * 결제 확인 모달을 등록 폼 위(z-300 포털)에 띄우는 동안 등록 폼을 유지한다.
     * 폼을 먼저 닫으면 결제 전/후로 목록이 잠깐 보였다 새 카드가 추가되며 다시 그려지는
     * 「다른 화면 출력됐다 다시 출력」 깜빡임이 생긴다. 결제 완료(created)에서 폼을 닫는다.
     */
    if (result.kind === 'payment_gate') {
      throw new RegisterPaymentPendingError();
    }
  };

  const confirmRegisterPointPayment = async (): Promise<boolean> => {
    if (!pendingRegisterCtx || registerPaymentBusyRef.current) return false;
    registerPaymentBusyRef.current = true;
    try {
      const { jobData } = pendingRegisterCtx;
      const supply = Math.max(0, Math.floor(registerListingFeeWon || 0));
      let stamped: Record<string, unknown>;
      try {
        stamped = await stampGuinRegisterAfterHold(jobData, supply);
      } catch (e) {
        console.error('[GuinContainer] stampGuinRegisterAfterHold failed', e);
        showAppAlert(
          e instanceof Error ? e.message : '포인트 결제에 실패했습니다.',
        );
        return false;
      }
      const result = await runGuinRegisterJob(stamped, registerViewer, null);
      await applyRegisterResult(result);
      if (result.kind !== 'created') {
        return false;
      }
      setPendingRegisterCtx(null);
      setRegisterListingFeeWon(0);
      return true;
    } finally {
      registerPaymentBusyRef.current = false;
    }
  };

  const handleCardClick = (job: GuinPostingRow) => {
    const decision = canOpenGuinMenuDetail(
      job as Record<string, unknown>,
      recruitMenuViewer,
    );
    if (!decision.allowed) {
      showAppAlert(decision.reason || '상세를 열 수 없습니다.');
      return;
    }
    openDetail(job);
  };

  const handleMatchConfirm = async (job: Record<string, unknown>) => {
    const row = job as GuinPostingRow;
    const block = guinMatchBlockedReason(
      row,
      viewer,
      listingStatusPool as GuinPostingRow[],
    );
    if (block) {
      showAppAlert(block);
      return;
    }
    const payload = guinApi.prepareGuinMatchConfirm(row, {
      userName,
      authUserId: resolvedAuthUserId || undefined,
      userRole,
    });
    closeDetail();
    setRecruitMatchPaymentCtx(null);
    try {
      const serverRes = await syncGuinMatchConfirmToServer(payload);
      const synced = mergeGuinMatchConfirmServerResponse(payload, serverRes);
      if (!synced?.serverMatchHistory) {
        const serverMsg = (serverRes as { message?: string })?.message;
        showAppAlert(serverMsg || '구인매칭 실패');
        return;
      }
      const oid = String(
        getItemId(synced.serverOrigin ?? synced.originServerPatch) || '',
      ).trim();
      setPostings((prev) => {
        const next = applyGuinMatchConfirmToItems(prev as Record<string, unknown>[], synced);
        return next.map((p) => {
          if ((p as any).isMatchHistory) return p as GuinPostingRow;
          if (oid && String(getItemId(p)) === oid) {
            const pool = buildGuinListingStatusPool(next, mhStatusRows);
            const index = buildRecruitActiveMhCountIndex(pool);
            const { status, isMatching } = recruitGuinCardDisplayState(
              p,
              pool,
              index,
              cardDisplayOpts,
            );
            return normalizeGuinPostingRow({
              ...p,
              status,
              isMatching,
            } as GuinPostingRow);
          }
          return p as GuinPostingRow;
        });
      });
      publishGuinMatchConfirmLocal(synced);
      onRecruitMatchConfirmed?.(synced);
      showAppAlert(
        '매칭이 확인되었습니다.\n[구인매칭] 탭에서 30분 내에 최종 확정을 진행해 주세요.\n(미확정 시 자동 취소됩니다)',
      );
      playGuinMatchLookingMp3AfterUiCommit();
      queueMicrotask(() => {
        onGuinTabChange?.('match');
      });
      scheduleGuinListRefreshAfterServerOk();
    } catch (e) {
      console.error('[GuinContainer] 매칭 서버 동기화 실패', e);
      if (handleRecruitMatchAuthError(e, auth.logout, setCurrentView)) {
        return;
      }
      const errMsg = e instanceof Error ? e.message : '구인매칭 실패';
      showAppAlert(errMsg);
    }
  };

  const confirmRecruitMatchPointPayment = async (): Promise<boolean> => {
    if (!recruitMatchPaymentCtx || recruitMatchPaymentBusyRef.current) return false;
    recruitMatchPaymentBusyRef.current = true;
    try {
      const sessionOk = ensureRecruitMatchSession({
        isAuthenticated: Boolean(auth?.isAuthenticated),
        logout: auth.logout,
        setCurrentView,
      });
      if (!sessionOk) {
        setRecruitMatchPaymentCtx(null);
        return false;
      }
      const job = recruitMatchPaymentCtx.job;
      const fee = getMenuFee('구인').applyFee;
      const feeTotal = recruitApplySupplyVatTotal(fee).total;
      const originId = String(getItemId(job));
      /** 건당매칭비용 서버 결제 — 성공한 결제 id 를 매칭내역에 실어 게이트를 통과한다 */
      let matchFeeChargeId = '';
      if (feeTotal > 0) {
        const paid = await payFeeCharge({
          kind: 'match',
          menuKey: '구인',
          targetId: `mh_${originId}`,
          originId,
        });
        if (!paid.ok) {
          showAppAlert(paid.message || '포인트 결제에 실패했습니다.');
          return false;
        }
        matchFeeChargeId = String(paid.charge?.id || '').trim();
      }
      const jobWithHold =
        matchFeeChargeId
          ? {
              ...job,
              matchFeeChargeId,
              errandApplyPointHoldId: matchFeeChargeId,
              errandApplyPointHoldAmount: feeTotal,
            }
          : { ...job };
      await handleMatchConfirm(jobWithHold as Record<string, unknown>);
      return true;
    } finally {
      recruitMatchPaymentBusyRef.current = false;
    }
  };

  const handleDeleteRequest = (id: string | number) => {
    const row = postings.find((p) => String(getItemId(p)) === String(id));
    showAppConfirm('삭제 하시겠습니까?', {
      onYes: async () => {
        guinMutationBusyRef.current = true;
        try {
          const target =
            row ?? ({ id: String(id) } as GuinPostingRow);
          const { ok } = await guinApi.deleteGuinPosting(target);
          if (!ok) {
            showAppAlert('삭제 처리 중 오류가 발생했습니다. 다시 시도해 주세요.');
            return;
          }
          const sid = String(id);
          setPostings((prev) =>
            prev.filter((p) => String(getItemId(p)) !== sid),
          );
          setShowRegister(false);
          setEditing(null);
          closeDetail();
          showAppAlert('삭제 되었습니다.');
          scheduleGuinListRefreshAfterServerOk();
        } catch (e) {
          console.error('[GuinContainer] ?? ?패', e);
          showAppAlert('삭제 처리 중 오류가 발생했습니다.');
        } finally {
          guinMutationBusyRef.current = false;
        }
      },
    });
  };

  const detailDisplayItem = detailItem;

  return (
    <>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {!isDetailOpen ? (
          <>
            <GuinListPageFilters
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              addrSido={addrSido}
              addrGungu={addrGungu}
              onAddrSidoChange={setAddrSido}
              onAddrGunguChange={setAddrGungu}
            />
            <GuinPage
              postings={filteredPostings}
              isLoading={isLoading}
              userName={userName}
              canRegister={canRegister}
              listingPool={listingStatusPool}
              mhCountIndex={mhCountIndex}
              mhPoolLoaded={mhPoolLoaded}
              onCardClick={handleCardClick}
              onFabClick={openRegisterModal}
              onOpenReviews={onOpenReviews}
              registerOpen={showRegister}
            />
          </>
        ) : null}

        <GuinDetailView
          open={isDetailOpen}
          layoutMode={detailLayoutMode}
          item={detailDisplayItem}
          detailLoading={detailLoading}
          detailReady={!!(detailRecord || detailDisplayItem)}
          detailError={detailError}
          userName={userName}
          userRole={(userRole ?? UserRole.WORKER) as UserRole}
          authUserId={authUserId || auth?.user?.id}
          mySignupAddress={recruitMySignupAddress}
          listPageAccent={GUIN_LIST_PAGE_ACCENT}
          setCurrentView={setCurrentView}
          displayLoginName={displayLoginName}
          onOpenMenu={onOpenMenu}
          headerShellClassName={`z-[160] ${headerShellClassName}`}
          headerTitleClassName={headerTitleClassName}
          headerUserClassName={headerUserClassName}
          stickyTopBar={stickyDetailTopBar}
          onOpenReviews={onOpenReviews}
          onClose={closeDetail}
          onEdit={(row) => {
            closeDetail();
            if (
              !promptLoginForMemberAction(
        Boolean(auth?.isAuthenticated),
        auth.logout,
        setCurrentView,
        '로그인 후 구인 등록을 이용해 주세요.',
              )
            ) {
              return;
            }
            setEditing(row as GuinPostingRow);
            setShowRegister(true);
          }}
          onDelete={handleDeleteRequest}
          onMatch={(row) => {
            if (
              !ensureRecruitMatchSession({
                isAuthenticated: Boolean(auth?.isAuthenticated),
                logout: auth.logout,
                setCurrentView,
              })
            ) {
              return;
            }
            const block = guinMatchBlockedReason(
              row as GuinPostingRow,
              viewer,
              listingStatusPool as GuinPostingRow[],
            );
            if (block) {
              showAppAlert(block);
              return;
            }
            closeDetail();
            setRecruitMatchPaymentCtx({ job: row as GuinPostingRow });
          }}
          allItems={listingStatusPool as GuinPostingRow[]}
          listingPool={listingStatusPool}
          mhCountIndex={mhCountIndex}
        />
      </div>

      <GuinRegisterModal
        isOpen={showRegister}
        onClose={() => {
          setShowRegister(false);
          setEditing(null);
        }}
        userRole={userRole ?? UserRole.EMPLOYER}
        userName={userName}
        pageTitle="구인"
        mode="job"
        initialData={editing}
        onRegister={handleRegisterJob}
        onDelete={handleDeleteRequest}
      />

      <PointPaymentConfirmModal
        isOpen={!!pendingRegisterCtx}
        title={recruitRegisterPaymentTitle('구인')}
        subtitle={
          '구인 · 구인 페이지에 등록합니다.\n' +
          '건당등록비는 결제 즉시 차감되며, 결제가 완료되면 등록됩니다.'
        }
        amount={Math.max(0, Math.floor(registerListingFeeWon || 0))}
        confirmPaidLabel="결제등록"
        variant="listingFee"
        onCancel={() => {
          setPendingRegisterCtx(null);
          setRegisterListingFeeWon(0);
        }}
        onConfirmPointerDown={unlockRecruitRegisterSubmitAudioForGesture}
        onConfirm={confirmRegisterPointPayment}
      />

      <PointPaymentConfirmModal
        isOpen={!!recruitMatchPaymentCtx}
        title={recruitMatchPaymentTitle('구인')}
        subtitle="건당매칭비용은 결제 즉시 차감되며, 신청자가 매칭 신청을 취소하면 자동 환급됩니다."
        amount={getMenuFee('구인').applyFee}
        confirmPaidLabel="결제매칭"
        variant="feeCharge"
        categoryLabel={'구인'}
        feeRowLabel="건당매칭비용"
        onCancel={() => setRecruitMatchPaymentCtx(null)}
        onConfirmPointerDown={unlockGuinMatchLookingSoundForGesture}
        onConfirm={confirmRecruitMatchPointPayment}
      />
    </>
  );
};

export default GuinContainer;
