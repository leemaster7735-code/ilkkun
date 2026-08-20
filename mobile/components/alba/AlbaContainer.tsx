/**
 * 아르바이트 V2 — 목록·등록·결제·삭제·매칭 확정 SSOT.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppView, UserRole } from '../../types';
import { albaApi } from '../../services/alba/albaApi';
import type { AlbaMatchConfirmResult } from '../../services/alba/albaMatchConfirm';
import {
  applyAlbaMatchConfirmToItems,
  mergeAlbaMatchConfirmServerResponse,
  syncAlbaMatchConfirmToServer,
} from '../../services/alba/albaMatchConfirm';
import type { AlbaPostingRow } from '../../services/alba/albaTypes';
import {
  albaMatchBlockedReason,
  isAlbaPostingOwner,
  type AlbaViewer,
} from '../../services/alba/albaRules';
import { recruitLiveListStatusDisplay, preserveRecruitListingIdentityFields } from '../../services/alba/albaMatchHelpers';
import { canOpenAlbaMenuDetail } from '../../services/alba/albaMenuRules';
import { normalizeAlbaPostingRow } from '../../services/alba/normalizeAlbaPosting';
import { shouldShowOnAlbaLiveList } from '../../services/alba/albaListingVisibility';
import {
  runAlbaRegisterJob,
  stampAlbaRegisterAfterHold,
  syncAlbaCreateToServer,
  syncAlbaUpdateToServer,
  type AlbaRegisterViewer,
} from '../../services/alba/albaRegister';
import { getItemId } from '../mobile/utils/itemHelpers';
import { canRegisterOnAlbaMenu } from '../../services/alba/albaMenuRules';
import {
  notifyAlbaListRefresh,
  subscribeAlbaListRefresh,
} from '../../services/alba/albaListRefresh';
import { showAppAlert, showAppConfirm } from '../../services/ui/appAlertStore';
import {
  onRecruitRegisterPageOpenGesture,
  playRecruitRegisterSubmitMp3AfterUiCommit,
  unlockRecruitRegisterSubmitAudioForGesture,
} from '../../services/ui/playRegistrationSound';
import { isRecruitEmployerAuthorListing } from '@ilkkun/api';
import type { RecruitMemberScope } from './AlbaListPageFilters';
import {
  getMenuFee,
  payFeeCharge,
  RegisterPaymentPendingError,
  recruitApplySupplyVatTotal,
  recruitMatchPaymentTitle,
  recruitRegisterPaymentTitle,
} from './../../services/alba/albaPlatform';
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './../../services/alba/albaPlatform';
import { resolveBackendMediaUrl } from '../../services/api/mediaUrl';
import {
  memberSignupAddressFromProfile,
  fetchMemberSignupAddress,
  resolveAlbaListingAddress,
} from '../../services/alba/albaListingAddresses';
import { mergeAlbaPostingsList } from '../../services/alba/mergeAlbaPostingsList';
import {
  applyAlbaOriginSyncToPostings,
  queueAlbaOriginRemove,
  clearAlbaOriginSyncPendingForIds,
} from '../../services/alba/albaOriginSyncBridge';
import {
  markJobDeletedLocally,
} from '../../services/alba/albaDeletedJobs';
import {
  loadAlbaPostingsFromSession,
  saveAlbaPostingsToSession,
} from '../../services/alba/albaPostingsSession';
import { safeCapacitorIsNativeAppShell } from '../../services/utils/capacitorSafe';
import {
  invalidateJobsListLiveCache,
  invalidateAlbaJobsListLiveCache,
} from '../../services/alba/albaRepoAccess';
import { useAuth } from '../../context/AuthContext';
import {
  ensureRecruitMatchSession,
  handleRecruitMatchAuthError,
  promptLoginForMemberAction,
} from '../../services/auth/memberSessionGate';
import AlbaPage from './AlbaPage';
import AlbaRegisterModal from './AlbaRegisterModal';
import { buildRecruitActiveMhCountIndex } from '../../services/alba/albaMatchHelpers';
import { useAlbaOriginSyncLive } from '../../hooks/useAlbaOriginSyncLive';
import { useRecruitMenuLiveListPolling } from '../../hooks/useRecruitMenuLiveListPolling';
import { useMenuRealtimeDemand } from '../../hooks/useAppRealtimeDemand';
import PointPaymentConfirmModal from '../mobile/modals/PointPaymentConfirmModal';
import AlbaDetailView from './AlbaDetailView';
import { ALBA_PAGE_ACCENT } from './albaPageAccent';
import { ALBA_MAINTENANCE_PURGE_RECEIPTS } from '../../services/alba/albaMaintenancePurges';
import AlbaListPageFilters from './AlbaListPageFilters';
import type { AlbaTabId } from './albaTabNav';
import { useAlbaListingDetail } from '../../hooks/useAlbaListingDetail';

export type AlbaContainerProps = {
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
  onAlbaMatchConfirmed?: (result: AlbaMatchConfirmResult) => void;
  onAlbaTabChange?: (tab: AlbaTabId) => void;
  onDetailOpenChange?: (open: boolean) => void;
  detailLayoutMode?: 'fullOverlay' | 'belowAppTopBar';
};

const AlbaContainer: React.FC<AlbaContainerProps> = ({
  userName,
  userRole,
  authUserId,
  displayLoginName,
  onMenuClick,
  onOpenReviews,
  setCurrentView,
  onOpenMenu,
  headerShellClassName,
  headerTitleClassName,
  headerUserClassName,
  stickyDetailTopBar,
  pageActive = true,
  onAlbaMatchConfirmed,
  onAlbaTabChange,
  onDetailOpenChange,
  detailLayoutMode = 'fullOverlay',
}) => {
  const auth = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('all');
  /** 회원유형 필터: 전체 / 개인회원 / 기업회원 (아르바이트는 개인·기업 모두 등록 가능) */
  const [memberScope, setMemberScope] = useState<RecruitMemberScope>('all');
  const [addrSido, setAddrSido] = useState('전국');
  const [addrGungu, setAddrGungu] = useState('전체');
  const [postings, setPostings] = useState<AlbaPostingRow[]>(() => {
    const session = loadAlbaPostingsFromSession();
    return applyAlbaOriginSyncToPostings(session);
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [editing, setEditing] = useState<AlbaPostingRow | null>(null);
  const {
    detailItem,
    detailRecord,
    detailLoading,
    detailError,
    isDetailOpen,
    openDetail,
    closeDetail,
  } = useAlbaListingDetail(postings);
  const [recruitMatchPaymentCtx, setRecruitMatchPaymentCtx] = useState<null | {
    job: AlbaPostingRow;
  }>(null);
  const [pendingRegisterCtx, setPendingRegisterCtx] = useState<null | {
    jobData: Record<string, unknown>;
  }>(null);
  const [registerListingFeeWon, setRegisterListingFeeWon] = useState(0);
  const registerPaymentBusyRef = useRef(false);
  const recruitMatchPaymentBusyRef = useRef(false);
  /** 등록·삭제 API 진행 중 외부 refresh 가 목록을 덮어쓰지 않도록 */
  const albaMutationBusyRef = useRef(false);

  useEffect(() => {
    onDetailOpenChange?.(isDetailOpen);
  }, [isDetailOpen, onDetailOpenChange]);

  const mhCountIndex = useMemo(() => {
    return buildRecruitActiveMhCountIndex(postings as Record<string, unknown>[]);
  }, [postings]);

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
    const local = memberSignupAddressFromProfile(lid);
    setRecruitMySignupAddress(local);
    if (!lid || local) return;
    let cancelled = false;
    void fetchMemberSignupAddress(lid).then((addr) => {
      if (!cancelled && addr) setRecruitMySignupAddress(addr);
    });
    return () => {
      cancelled = true;
    };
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

  const registerViewer: AlbaRegisterViewer = useMemo(
    () => ({
      userName,
      authUserId: authUserId || auth?.user?.id,
      memberNo: auth?.user?.memberNo,
      userRole,
      repImageUrl,
    }),
    [userName, authUserId, auth?.user?.id, auth?.user?.memberNo, userRole, repImageUrl],
  );

  const viewer: AlbaViewer = {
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
    if (memberScope !== 'all') {
      list = list.filter((p) => {
        const isEmployer = isRecruitEmployerAuthorListing(
          p as Record<string, unknown>,
          '아르바이트',
        );
        return memberScope === 'employer' ? isEmployer : !isEmployer;
      });
    }
    if (addrSido !== '전국') {
      list = list.filter((p) => {
        const addr =
          resolveAlbaListingAddress(p as Record<string, unknown>) ||
          String((p as any).address || '').trim();
        if (!addr.includes(addrSido)) return false;
        if (addrGungu !== '전체' && !addr.includes(addrGungu)) return false;
        return true;
      });
    }
    return list
      .filter((p) => shouldShowOnAlbaLiveList(p as Record<string, unknown>))
      .map((p) => {
        const displayStatus =
          recruitLiveListStatusDisplay(p as Record<string, unknown>, postings) ||
          String((p as any).status || '');
        return normalizeAlbaPostingRow({
          ...p,
          status: displayStatus,
          isMatching:
            displayStatus === '매칭중' ||
            Number((p as any).recruitCurrent ?? 0) > 0,
        } as AlbaPostingRow);
      });
  }, [postings, selectedCategory, memberScope, addrSido, addrGungu]);

  const loadAlbaPostings = useCallback(
    async (opts?: {
      silent?: boolean;
      bustLiveCache?: boolean;
      force?: boolean;
    }) => {
      const silent = opts?.silent !== false;
      if (!silent) setIsLoading(true);
      try {
        const force = opts?.force === true;
        const list = await albaApi.fetchAlbaPostings({
          clearOfflineCache: force || opts?.bustLiveCache === true,
          bustLiveCache: force || opts?.bustLiveCache === true,
        });
        clearAlbaOriginSyncPendingForIds(list);
        setPostings((prev) =>
          applyAlbaOriginSyncToPostings(mergeAlbaPostingsList(prev, list)),
        );
      } catch (e) {
        console.warn('[AlbaContainer] 목록 로드 실패', e);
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
      markJobDeletedLocally(jobId);
      if (originId) markJobDeletedLocally(originId);
      for (const id of ids) queueAlbaOriginRemove(id);
      setPostings((prev) =>
        applyAlbaOriginSyncToPostings(
          prev.filter((p) => !ids.includes(String(getItemId(p)))),
        ),
      );
      if (detailItem && ids.includes(String(getItemId(detailItem)))) {
        closeDetail();
      }
      invalidateAlbaJobsListLiveCache();
      queueMicrotask(() => {
        void loadAlbaPostings({ silent: true, bustLiveCache: true, force: true });
      });
    },
    [loadAlbaPostings, detailItem, closeDetail],
  );

  const scheduleAlbaListRefreshAfterServerOk = useCallback(() => {
    invalidateJobsListLiveCache('아르바이트');
    queueMicrotask(() => {
      void loadAlbaPostings({ silent: true, bustLiveCache: true, force: true });
    });
  }, [loadAlbaPostings]);

  /** 웹 새 빌드 1회 — 오프라인 목록 캐시만 비움 (로드는 폴링 훅) */
  useEffect(() => {
    if (!pageActive || safeCapacitorIsNativeAppShell()) return;
    try {
      const build = String(
        (window as unknown as { __ILKKUN_BUILD__?: string }).__ILKKUN_BUILD__ || '',
      ).trim();
      const bootKey = 'ilkkun_alba_web_force_build';
      if (build && sessionStorage.getItem(bootKey) !== build) {
        sessionStorage.setItem(bootKey, build);
        albaApi.clearOfflineCache();
      }
    } catch {
      /* ignore */
    }
  }, [pageActive]);

  const menuRealtimeDemand = useMenuRealtimeDemand('alba');

  useRecruitMenuLiveListPolling(
    pageActive,
    loadAlbaPostings,
    () => !albaMutationBusyRef.current,
    {
      hasWarmCache: () => loadAlbaPostingsFromSession().length > 0,
      realtimeDemand: menuRealtimeDemand,
    },
  );

  useEffect(() => {
    saveAlbaPostingsToSession(
      postings.filter((p) => shouldShowOnAlbaLiveList(p as Record<string, unknown>)),
    );
  }, [postings]);

    /** 운영 접수번호 — 로컬 blocklist·회원 Bearer purge 시 403·콘솔 스팸 방지 */
  useEffect(() => {
    for (const receipt of ALBA_MAINTENANCE_PURGE_RECEIPTS) {
      void albaApi.purgeAlbaByListingReceipt(receipt, { server: false });
    }
  }, []);

  useEffect(() => {
    const bump = (d?: { page?: string; bustLiveCache?: boolean }) => {
      const p = String(d?.page || '').trim();
      if (p && p !== '아르바이트') return;
      if (albaMutationBusyRef.current) return;
      const hard = d?.bustLiveCache === true;
      const loadOpts = { silent: true, bustLiveCache: hard, force: hard };
      if (loadOpts.bustLiveCache) invalidateAlbaJobsListLiveCache();
      void loadAlbaPostings(loadOpts);
    };
    const unsubRefresh = subscribeAlbaListRefresh((d) => {
      bump(d);
    });
    /** 삭제·취소 이벤트 — 메모리·세션·상세 즉시 제거 */
    const onRemoved = (e: Event) => {
      const d = (e as CustomEvent).detail as {
        jobId?: string;
        originId?: string;
        menuKey?: string;
        action?: string;
      } | undefined;
      const jobId = String(d?.jobId || '').trim();
      if (!jobId) return;
      const mk = String(d?.menuKey || '').trim();
      if (mk && mk !== 'alba' && mk !== 'alba_match' && mk !== 'match') return;
      applyRemovedJobIds(jobId, String(d?.originId || '').trim() || undefined);
    };
    window.addEventListener('ilkkun_job_removed', onRemoved);
    return () => {
      unsubRefresh();
      window.removeEventListener('ilkkun_job_removed', onRemoved);
    };
  }, [loadAlbaPostings, applyRemovedJobIds]);

  /** 매칭 확정·취소 SSE/동기 이벤트 — 열린 구인 목록에 구인중/매칭중 즉시 반영 */
  useAlbaOriginSyncLive(applyAlbaOriginSyncToPostings, setPostings, pageActive);

  const canRegister =
    canRegisterOnAlbaMenu(userRole) || userRole === UserRole.SUPER_ADMIN;

  const openRegisterModal = () => {
    if (
      !promptLoginForMemberAction(
        Boolean(auth?.isAuthenticated),
        auth.logout,
        setCurrentView,
        '로그인 후 아르바이트 등록을 이용해 주세요.',
      )
    ) {
      return;
    }
    setEditing(null);
    setShowRegister(true);
    onRecruitRegisterPageOpenGesture(true);
  };

  const applyRegisterResult = async (
    result: Awaited<ReturnType<typeof runAlbaRegisterJob>>,
  ) => {
    if (result.kind === 'payment_gate') {
      setRegisterListingFeeWon(result.supplyWon);
      setPendingRegisterCtx({ jobData: result.jobData });
      return;
    }
    if (result.kind === 'updated') {
      setShowRegister(false);
      setEditing(null);
      albaMutationBusyRef.current = true;
      try {
        const sync = await syncAlbaUpdateToServer(result.row);
        if (!sync.ok) {
          showAppAlert('수정 저장에 실패했습니다. 다시 시도해 주세요.');
          return;
        }
        const row = normalizeAlbaPostingRow(result.row);
        setPostings((prev) =>
          prev.map((p) =>
            String(getItemId(p)) === String(getItemId(row)) ? row : p,
          ),
        );
        showAppAlert('수정 되었습니다.');
        scheduleAlbaListRefreshAfterServerOk();
      } finally {
        albaMutationBusyRef.current = false;
      }
      return;
    }
    if (result.kind === 'created') {
      const stamped = normalizeAlbaPostingRow({
        ...result.row,
        _localUpdatedAt: Date.now(),
        _albaLocalPending: true,
      } as AlbaPostingRow);
      const localId = result.localId;
      setShowRegister(false);
      setEditing(null);
      albaMutationBusyRef.current = true;
      setPostings((prev) => {
        const next = [
          stamped,
          ...prev.filter((p) => String(getItemId(p)) !== localId),
        ];
        if (safeCapacitorIsNativeAppShell()) {
          saveAlbaPostingsToSession(next);
        }
        return next;
      });
      notifyAlbaListRefresh('아르바이트');
      /** 등록 성공 + 모달/폼 닫힘 이후 목록이 다시 그려진 직후 효과음 */
      if (!editing) playRecruitRegisterSubmitMp3AfterUiCommit();
      showAppAlert('등록 되었습니다.');
      try {
        const sync = await syncAlbaCreateToServer(stamped, localId);
        if (!sync.ok) {
          setPostings((prev) =>
            prev.filter((p) => String(getItemId(p)) !== localId),
          );
          return;
        }
        const serverRow = normalizeAlbaPostingRow({
          ...sync.row,
          _localUpdatedAt: Date.now(),
          _albaLocalPending: false,
        } as AlbaPostingRow);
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
            saveAlbaPostingsToSession(next);
          }
          return next;
        });
        notifyAlbaListRefresh('아르바이트');
        scheduleAlbaListRefreshAfterServerOk();
      } finally {
        albaMutationBusyRef.current = false;
      }
    }
  };

  const handleRegisterJob = async (jobData: Record<string, unknown>) => {
    let result!: Awaited<ReturnType<typeof runAlbaRegisterJob>>;
    try {
      const existing =
        editing ??
        postings.find((p) => String(getItemId(p)) === String(getItemId(jobData))) ??
        null;
      result = await runAlbaRegisterJob(jobData, registerViewer, existing);
      await applyRegisterResult(result);
    } catch (e) {
      if (e instanceof Error && e.message === 'INSUFFICIENT_POINTS') return;
      console.error('[AlbaContainer] 등록 실패', e);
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
        stamped = await stampAlbaRegisterAfterHold(jobData, supply);
      } catch (e) {
        console.error('[AlbaContainer] stampAlbaRegisterAfterHold failed', e);
        showAppAlert(
          e instanceof Error ? e.message : '포인트 결제에 실패했습니다.',
        );
        return false;
      }
      setPendingRegisterCtx(null);
      setRegisterListingFeeWon(0);
      const result = await runAlbaRegisterJob(stamped, registerViewer, null);
      await applyRegisterResult(result);
      return true;
    } finally {
      registerPaymentBusyRef.current = false;
    }
  };

  const handleCardClick = (job: AlbaPostingRow) => {
    const decision = canOpenAlbaMenuDetail(
      job as Record<string, unknown>,
      recruitMenuViewer,
      '아르바이트',
    );
    if (!decision.allowed) {
      showAppAlert(decision.reason || '상세를 열 수 없습니다.');
      return;
    }
    openDetail(job);
  };

  const handleMatchConfirm = async (job: Record<string, unknown>) => {
    const row = job as AlbaPostingRow;
    const block = albaMatchBlockedReason(row, viewer, postings);
    if (block) {
      showAppAlert(block);
      return;
    }
    const payload = albaApi.prepareAlbaMatchConfirm(row, {
      userName,
      authUserId: resolvedAuthUserId || undefined,
      userRole,
    });
    closeDetail();
    setRecruitMatchPaymentCtx(null);
    try {
      const serverRes = await syncAlbaMatchConfirmToServer(payload);
      const synced = mergeAlbaMatchConfirmServerResponse(payload, serverRes);
      if (!synced?.serverMatchHistory) {
        const serverMsg = (serverRes as { message?: string })?.message;
        showAppAlert(serverMsg || '아르바이트매칭 실패');
        return;
      }
      const oid = String(
        getItemId(synced.serverOrigin ?? synced.originServerPatch) || '',
      ).trim();
      setPostings((prev) => {
        const next = applyAlbaMatchConfirmToItems(prev as Record<string, unknown>[], synced);
        return next.map((p) => {
          if ((p as any).isMatchHistory) return p as AlbaPostingRow;
          if (oid && String(getItemId(p)) === oid) {
            const displayStatus =
              recruitLiveListStatusDisplay(p, next) ||
              String((p as any).status || '구인중');
            return normalizeAlbaPostingRow({
              ...p,
              status: displayStatus,
              isMatching:
                displayStatus === '매칭중' ||
                Number((p as any).recruitCurrent ?? 0) > 0,
            } as AlbaPostingRow);
          }
          return p as AlbaPostingRow;
        });
      });
      onAlbaMatchConfirmed?.(synced);
      showAppAlert(
        '매칭이 확인되었습니다.\n[아르바이트매칭] 탭에서 30분 내에 최종 확정을 진행해 주세요.\n(미확정 시 자동 취소됩니다)',
      );
      queueMicrotask(() => {
        onAlbaTabChange?.('match');
      });
      scheduleAlbaListRefreshAfterServerOk();
    } catch (e) {
      console.error('[AlbaContainer] 매칭 서버 동기화 실패', e);
      if (
        handleRecruitMatchAuthError(e, auth.logout, setCurrentView)
      ) {
        return;
      }
      const errMsg = e instanceof Error ? e.message : '아르바이트매칭 실패';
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
      const fee = getMenuFee('아르바이트').applyFee;
      const feeTotal = recruitApplySupplyVatTotal(fee).total;
      const originId = String(getItemId(job));
      /** 건당매칭비용 서버 결제 — 성공한 결제 id 를 매칭내역에 실어 게이트를 통과한다 */
      let matchFeeChargeId = '';
      if (feeTotal > 0) {
        const paid = await payFeeCharge({
          kind: 'match',
          menuKey: '아르바이트',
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
        albaMutationBusyRef.current = true;
        try {
          const target =
            row ?? ({ id: String(id) } as AlbaPostingRow);
          const { ok } = await albaApi.deleteAlbaPosting(target);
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
          scheduleAlbaListRefreshAfterServerOk();
        } catch (e) {
          console.error('[AlbaContainer] 삭제 실패', e);
          showAppAlert('삭제 처리 중 오류가 발생했습니다.');
        } finally {
          albaMutationBusyRef.current = false;
        }
      },
    });
  };

  return (
    <>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {!isDetailOpen ? (
          <>
            <AlbaListPageFilters
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              memberScope={memberScope}
              onSelectMemberScope={setMemberScope}
              addrSido={addrSido}
              addrGungu={addrGungu}
              onAddrSidoChange={setAddrSido}
              onAddrGunguChange={setAddrGungu}
            />
            <AlbaPage
              postings={filteredPostings}
              isLoading={isLoading}
              userName={userName}
              canRegister={canRegister}
              listingPool={postings}
              mhCountIndex={mhCountIndex}
              onCardClick={handleCardClick}
              onFabClick={openRegisterModal}
              onOpenReviews={onOpenReviews}
            />
          </>
        ) : null}

        <AlbaDetailView
        open={isDetailOpen}
        layoutMode={detailLayoutMode}
        item={detailItem}
        detailLoading={detailLoading}
        detailReady={!!detailRecord}
        detailError={detailError}
        userName={userName}
        userRole={(userRole ?? UserRole.WORKER) as UserRole}
        authUserId={authUserId || auth?.user?.id}
        mySignupAddress={recruitMySignupAddress}
        listPageAccent={ALBA_PAGE_ACCENT}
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
              '로그인 후 아르바이트 수정을 이용해 주세요.',
            )
          ) {
            return;
          }
          setEditing(row as AlbaPostingRow);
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
          closeDetail();
          setRecruitMatchPaymentCtx({ job: row as AlbaPostingRow });
        }}
        allItems={postings}
        listingPool={postings}
        mhCountIndex={mhCountIndex}
      />
      </div>

      <AlbaRegisterModal
        isOpen={showRegister}
        onClose={() => {
          setShowRegister(false);
          setEditing(null);
        }}
        userRole={userRole ?? UserRole.EMPLOYER}
        userName={userName}
        pageTitle="아르바이트"
        initialData={editing}
        onRegister={handleRegisterJob}
        mode={userRole === UserRole.WORKER ? 'seeker' : 'job'}
        onDelete={handleDeleteRequest}
      />

      <PointPaymentConfirmModal
        isOpen={!!pendingRegisterCtx}
        title={recruitRegisterPaymentTitle('아르바이트')}
        subtitle={
          '아르바이트 · 아르바이트 페이지에 등록합니다.\n' +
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
        title={recruitMatchPaymentTitle('아르바이트')}
        subtitle="건당매칭비용은 결제 즉시 차감되며, 신청자가 매칭 신청을 취소하면 자동 환급됩니다."
        amount={getMenuFee('아르바이트').applyFee}
        confirmPaidLabel="결제매칭"
        variant="feeCharge"
        categoryLabel={'아르바이트'}
        feeRowLabel="건당매칭비용"
        onCancel={() => setRecruitMatchPaymentCtx(null)}
        onConfirm={confirmRecruitMatchPointPayment}
      />
    </>
  );
};

export default AlbaContainer;
