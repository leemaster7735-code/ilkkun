/**
 * ErrandPageMain.tsx
 * 심부름(Errand) 전용 페이지.
 */
import React, { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore } from 'react';

const ErrandMatchingModal = lazy(() => import('./modals/ErrandMatchingModal'));
const ErrandCompletedDetailModal = lazy(() => import('./modals/ErrandCompletedDetailModal'));
const PointPaymentConfirmModal = lazy(() => import('../modals/PointPaymentConfirmModal'));
const ErrandRegisterModal = lazy(() => import('./ErrandRegisterModal'));

import { useErrandAiToggleControls } from './useErrandAiToggleControls';
import { useErrandProgressLiveRoute } from '../../../hooks/useErrandProgressLiveRoute';
import { useErrandApply } from './useErrandApply';
import ErrandMatchTab from './ErrandMatchTab';
import ErrandChatTab from './ErrandChatTab';
import MenuThreeTabBar from '../common/MenuThreeTabBar';
import { useMenuThreeTabSwipe } from '../common/useMenuThreeTabSwipe';
import { useTabSlideTransition } from '../common/useTabSlideTransition';
import { useMenuChatTabFromPush } from '../../../hooks/useMenuChatTabFromPush';
import { useMenuChatConversationOpen } from '../../../hooks/useMenuChatConversationOpen';
import { useMenuChatUnread } from '../../../hooks/useMenuChatUnread';
import {
  guardMenuChatTabChange,
  useMenuChatPageEnabled,
  useMenuChatPageTabGuard,
} from '../../../hooks/useMenuChatPageEnabled';
import { listErrandTradeRoomsForUser } from '../../../services/errand/errandChatStore';
import { getMenuThreeTabDefs } from '../common/menuThreeTabPresets';
import { consumeErrandInitialTab, subscribeErrandTabSwitch, type ErrandTabId } from './errandTabNav';
import {
  ERRAND_CATEGORY_CANONICAL,
  isErrandCategoryRow,
  isErrandMatchHistoryRow,
  errandActivePendingApplicantCount,
} from '@ilkkun/errand-rules';
import {
  getMenuFee,
  hasUserPendingApplicationForOrigin,
  recruitMatchPaymentTitle,
} from '../../../services/errand/errandPlatform';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileAppTopBar from '../common/MobileAppTopBar';
import DraggableFixedButton from '../common/DraggableFixedButton';
import PageNoticeBanner from '../common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../common/PageUnderNoticeAdStrip';
import { subPageTitleToPageAdSlot } from '../../../services/pageAds/pageAdSlotMap';
import { Plus } from 'lucide-react';
import {
  ERRAND_HEADER_CONTAINER,
  ERRAND_HEADER_THEME,
  ERRAND_PAGE_CONTENT_SLOT,
} from './theme/errandPageTheme';
import { menuScopedLocalKey } from '../../../services/storage/menuScopedStorage';
import {
  errandRepo,
  peekErrandListForInstantUI,
  removeErrandMatchHistoryPeekRows,
} from '../../../services/errand/errandRepoAccess';
import {
  filterRowsByRemovedJobIds,
  useErrandJobsLiveSync,
} from '../../../services/errand/errandJobsLiveSync';
import { filterOutDeletedJobs, markJobDeletedLocally, reconcileLocalDeleteBlocklistWithServerRows } from '../../../services/errand/errandDeletedJobs';
import { shouldHideErrandListingFromPublic } from '../../../services/errand/errandListingDeadline';
import { isErrandCompletedOriginRow } from '../../../services/errand/errandCompletedTabFilter';
import {
  mergeErrandListOriginWithLocalPrev,
  resolveErrandListingAddress,
} from '../../../services/errand/errandListingDisplay';
import { subscribeErrandMhSync } from '../../../services/errand/errandMatchMhSync';
import { getErrandOriginListingId } from '../../../services/errand/errandOriginListingId';
import { mergeErrandListOriginsWithMatchHistories, mergeErrandListMhRows, syncErrandOriginListingStatusFromProgressCount } from '../../../services/errand/errandListLiveMerge';
import { peekErrandMatchHistories } from '../../../services/errand/errandMatchTabApi';
import { readErrandPendingMatchHistories, removeErrandPendingMatchHistories } from '../../../services/errand/errandPendingMatchHistory';
import { useErrandListLivePolling } from '../../../hooks/useErrandListLivePolling';
import { useContentRealtimeDemand } from '../../../hooks/useAppRealtimeDemand';
import {
  bustActiveMemberTradeProgressCache,
  hasActiveMemberTradeProgressForMenu,
} from '../../../services/menuIsolation/menuActiveProgressTradeChat';
import { useDocumentVisible } from '../../../hooks/useDocumentVisible';
import {
  MOBILE_LISTING_LIST_STACK,
  MOBILE_LIST_PAGE_TAB_PANEL,
} from '../common/mobileListingCardShell';
import { MOBILE_CHAT_PAGE_BG } from '../common/kakaoChatRoomListUi';

import ErrandOriginListCard, { errandOriginListCardKey } from './ErrandOriginListCard';
import ErrandAiAutoDispatchToggle from './ui/ErrandAiAutoDispatchToggle';
import ErrandListPageFilters from './ui/ErrandListPageFilters';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { playRecruitRegisterSubmitMp3AfterUiCommit, unlockRegistrationAudioForGesture } from '../../../services/ui/playRegistrationSound';
import { getItemId } from '../utils/itemHelpers';
import {
  getErrandAiUiSnapshot,
  getErrandAiUiServerSnapshot,
  subscribeErrandAiRuntimeUi,
} from '../../../services/errand/errandAiAutoDispatchRuntime';
import { useErrandAiDispatchConfig } from './useErrandAiDispatchConfig';
import { errandMergedListUnchanged } from '../../../services/errand/mergeErrandListPoll';

export interface ErrandPageMainProps {
  [key: string]: any;
}

export default function ErrandPageMain(props: ErrandPageMainProps) {
  const { title, userName, userRole, authUserId, onMenuClick, toggleMenu, setCurrentView } = props;

  const [errandTab, setErrandTab] = useState<ErrandTabId>(
    () => consumeErrandInitialTab() ?? 'list',
  );

  const isErrandPage = isErrandCategoryRow({ category: title });

  const displayLoginName = (() => {
    const cleaned = String(userName || '')
      .replace(/\(\ud14c\uc2a4\ud2b8\)/g, '')
      .replace(/\uac1c\uc778\ud68c\uc6d0|\uae30\uc5c5\ud68c\uc6d0/g, '')
      .trim();
    return cleaned || '\uC774\uC6A9\uC790';
  })();

  // Internal state (previously from parent)
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  /** 목록 카드 클릭 시 일반 상세 — AI 전용 상세는 ErrandAiAutoDispatchHost 가 전역 소유 */
  const [matchingJob, setMatchingJob] = useState<any | null>(null);
  const [errandCompletedDetailOrigin, setErrandCompletedDetailOrigin] = useState<any | null>(null);
  const [errandCompletedDetailMatchRow, setErrandCompletedDetailMatchRow] = useState<any | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerInitialData, setRegisterInitialData] = useState<any | null>(null);
  const [errandListApplyEntrySource, setErrandListApplyEntrySource] = useState<'list' | 'ai' | null>(null);
  const [matchTabOverlayOpen, setMatchTabOverlayOpen] = useState(false);
  const [addrSido, setAddrSido] = useState('전국');
  const [addrGungu, setAddrGungu] = useState('전체');

  const aiUi = useSyncExternalStore(
    subscribeErrandAiRuntimeUi,
    getErrandAiUiSnapshot,
    getErrandAiUiServerSnapshot,
  );
  /** AI 상세가 열려 있으면 목록 live poll 잠시 중단(발열) */
  const aiProposalOpen = !!aiUi.proposalJobId;
  const adminAiDispatchEnabled = useErrandAiDispatchConfig().enabled;
  /** AI ON + 제안 없음 — 배민 대기(목록 주기 HTTP 없음, SSE·FCM만) */
  const errandAiDispatchWaiting =
    adminAiDispatchEnabled && aiUi.sessionEnabled && !aiProposalOpen;

  /** 목록 상세(belowAppTopBar) — AI 전용 상세는 전역 Host */
  const listDetailOpen = !!matchingJob && errandListApplyEntrySource !== 'ai';

  const contentRealtimeDemand = useContentRealtimeDemand();
  const errandProgressActive = useMemo(() => {
    bustActiveMemberTradeProgressCache();
    return hasActiveMemberTradeProgressForMenu('errand', { authUserId, userName });
  }, [authUserId, userName, items]);
  const pageVisible = useDocumentVisible();
  const listLiveActive =
    pageVisible && errandTab === 'list' && !listDetailOpen && !aiProposalOpen;
  /** AI 대기 중 목록 HTTP 폴링·광고 캐러셀 정지 — SSE·FCM 배차만 유지(발열↓) */
  const errandAiDispatchIdle =
    errandAiDispatchWaiting && pageVisible && errandTab === 'list' && !listDetailOpen;
  const listPollActive = listLiveActive && !errandAiDispatchIdle;
  /** 심부름 진행 MH만 빠른 폴링 — AI 대기·타 메뉴 MH 시 baseline만 */
  const listFastPoll =
    listPollActive && !errandAiDispatchWaiting && errandProgressActive;
  const adCarouselLive = pageVisible && contentRealtimeDemand && !errandAiDispatchIdle;

  const loadDataRef = useRef<(() => void) | null>(null);
  const listReloadHoldUntilRef = useRef(0);

  /** 상세 닫기 직후 폴링·live sync reload 가 목록 DOM 을 덮어쓰며 깜박이지 않도록 잠시 억제 */
  const closeListDetail = useCallback(() => {
    listReloadHoldUntilRef.current = Date.now() + 1_200;
    setMatchingJob(null);
    setErrandListApplyEntrySource(null);
  }, []);

  /** AI 자동배차 전면 상세가 열리면 목록 상세를 닫아 이중 겹침·멈춤 방지 */
  useEffect(() => {
    const onAiOpen = () => {
      closeListDetail();
      try {
        window.dispatchEvent(new CustomEvent('ilkkun-errand-match-close-overlay'));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('ilkkun-ai-proposal-open', onAiOpen);
    window.addEventListener('ilkkun-errand-close-list-detail', onAiOpen);
    return () => {
      window.removeEventListener('ilkkun-ai-proposal-open', onAiOpen);
      window.removeEventListener('ilkkun-errand-close-list-detail', onAiOpen);
    };
  }, [closeListDetail]);

  /** 목록 상세 모달 — 이미 진행 중 신청이면 「진행중」 disabled 버튼 */
  const errandUserAlreadyApplied = useMemo(() => {
    if (!matchingJob) return false;
    const originId =
      getErrandOriginListingId(matchingJob as Record<string, unknown>) ||
      String(getItemId(matchingJob) || '').trim();
    if (!originId) return false;
    return hasUserPendingApplicationForOrigin(
      originId,
      items as ReadonlyArray<Record<string, unknown>>,
      { userName, authUserId },
    );
  }, [matchingJob, items, userName, authUserId]);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    if (Date.now() < listReloadHoldUntilRef.current) return;
    try {
      const bust = opts?.bustLiveCache;
      const data = await errandRepo.getErrandList({ bustLiveCache: bust });
      const origins = filterOutDeletedJobs(data as Record<string, unknown>[]).filter(
        (row) => !shouldHideErrandListingFromPublic(row),
      ) as Record<string, unknown>[];
      reconcileLocalDeleteBlocklistWithServerRows(origins);
      const peekMh = peekErrandMatchHistories();
      const pendingMh = readErrandPendingMatchHistories();
      const mhPool = mergeErrandListMhRows([], [...peekMh, ...pendingMh]);
      setItems((prev) => {
        const merged = mergeErrandListOriginsWithMatchHistories(
          origins,
          prev as Record<string, unknown>[],
          mhPool,
        );
        if (errandMergedListUnchanged(prev as Record<string, unknown>[], merged)) {
          return prev;
        }
        return merged;
      });
    } catch (e) {
      console.error('[Errand] reload error', e);
    }
  }, []);

  /** 목록 탭 — AI 대기 중에는 SSE 삭제 반영만, 주기 reload 없음 */
  useErrandJobsLiveSync({
    pageTitle: title,
    enabled: listPollActive,
    onRemoveIds: (ids) => {
      setItems((prev) => filterRowsByRemovedJobIds(prev as Record<string, unknown>[], ids) as any[]);
      setMatchingJob((cur) => {
        if (!cur) return null;
        const cid = String((cur as { id?: unknown }).id ?? '');
        return ids.includes(cid) ? null : cur;
      });
    },
    onRefresh: (opts) => {
      void reloadErrandList({ bustLiveCache: opts?.bustLiveCache ?? true });
    },
  });

  useErrandListLivePolling(listPollActive, reloadErrandList, { fastPoll: listFastPoll });

  useEffect(() => {
    void import('../../../styles/recruit-shared.css');
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load(bust?: boolean) {
      const cached = peekErrandListForInstantUI();
      const peekMh = peekErrandMatchHistories();
      const pendingMh = readErrandPendingMatchHistories();
      const optimisticMh = mergeErrandListMhRows(peekMh, pendingMh);
      const hasInstant = !!(cached?.length && !bust);
      if (hasInstant) {
        setItems((prev) =>
          mergeErrandListOriginsWithMatchHistories(
            filterOutDeletedJobs(cached as Record<string, unknown>[]).filter(
              (row) => !shouldHideErrandListingFromPublic(row),
            ) as Record<string, unknown>[],
            prev as Record<string, unknown>[],
            optimisticMh,
          ),
        );
      } else if (!cancelled) {
        setLoading(true);
      }
      try {
        const data = await errandRepo.getErrandList({ bustLiveCache: bust });
        if (!cancelled) {
          const origins = filterOutDeletedJobs(data as Record<string, unknown>[]).filter(
            (row) => !shouldHideErrandListingFromPublic(row),
          ) as Record<string, unknown>[];
          reconcileLocalDeleteBlocklistWithServerRows(origins);
          const mhPool = optimisticMh;
          setItems((prev) => {
            const merged = mergeErrandListOriginsWithMatchHistories(
              origins,
              prev as Record<string, unknown>[],
              mhPool,
            );
            if (errandMergedListUnchanged(prev as Record<string, unknown>[], merged)) {
              return prev;
            }
            return merged;
          });
        }
      } catch (e) {
        console.error('[Errand] load error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDataRef.current = () => {
      void load(true);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [title]);

  useEffect(() => {
    return subscribeErrandTabSwitch((tab) => setErrandTab(tab));
  }, []);

  /** AI·수동 매칭 직후 목록 카드 대기중→매칭중 즉시 반영 */
  useEffect(() => {
    if (!isErrandPage) return;
    return subscribeErrandMhSync((detail) => {
      const removeIds = [
        ...(detail.matchHistoryIdsToRemove || []),
        ...(detail.cancelled && detail.matchHistoryId ? [detail.matchHistoryId] : []),
      ].filter(Boolean) as string[];

      if (removeIds.length) {
        for (const id of removeIds) markJobDeletedLocally(id);
        removeErrandPendingMatchHistories(removeIds);
        removeErrandMatchHistoryPeekRows(removeIds);
      }

      setItems((prev) => {
        let next = prev.filter((row) => !removeIds.includes(String(getItemId(row))));

        if (detail.matchHistory && !detail.cancelled) {
          const mhId = String(getItemId(detail.matchHistory)).trim();
          const mhRow = {
            ...(detail.matchHistory as Record<string, unknown>),
            isMatchHistory: true,
          };
          next = next.filter((row) => String(getItemId(row)) !== mhId);
          next = [mhRow, ...next];
        }

        if (detail.origin && typeof detail.origin === 'object') {
          const oid = getErrandOriginListingId(detail.origin as Record<string, unknown>);
          const inProgress = detail.cancelled
            ? 0
            : oid
              ? errandActivePendingApplicantCount(
                  oid,
                  next.filter((row) => isErrandMatchHistoryRow(row)) as any[],
                )
              : 0;
          const originPatch = syncErrandOriginListingStatusFromProgressCount(
            detail.origin as Record<string, unknown>,
            inProgress,
          );
          let found = false;
          next = next.map((row) => {
            if (isErrandMatchHistoryRow(row)) return row;
            if (getErrandOriginListingId(row as Record<string, unknown>) === oid) {
              found = true;
              return { ...row, ...originPatch, _localUpdatedAt: Date.now() };
            }
            return row;
          });
          if (!found && oid) {
            next = [...next, { ...originPatch, _localUpdatedAt: Date.now() }];
          }
        }

        return next.filter((row) => {
          if (isErrandMatchHistoryRow(row)) return true;
          return !shouldHideErrandListingFromPublic(row as Record<string, unknown>);
        });
      });
    });
  }, [isErrandPage]);

  const {
    errandAiAutoDispatchEnabled,
    errandAiEnableBusy,
    errandAiAdminDisabled,
    enableErrandAiAutoDispatch,
    disableErrandAiAutoDispatch,
  } = useErrandAiToggleControls();
  useErrandProgressLiveRoute(authUserId, userName);

  const {
    errandApplyPaymentCtx,
    setErrandApplyPaymentCtx,
    handleErrandApplyToMatchHistory,
    confirmErrandApplyPointPayment,
  } = useErrandApply({
    setItems,
    setMatchingJob,
    setErrandListApplyEntrySource,
    userName,
    userRole,
    authUserId,
    onMenuClick,
    onGoToMatchTab: () => setErrandTab('match'),
    toggleMenu,
  });

  /** Android 뒤로가기 — 모달 먼저 닫기(페이지 전환 깜박임·레이어 잔류 방지) */
  useEffect(() => {
    const onAndroidBack = (e: Event) => {
      if (aiProposalOpen) {
        e.preventDefault();
        try {
          window.dispatchEvent(new CustomEvent('ilkkun-errand-ai-proposal-back'));
        } catch {
          /* ignore */
        }
        return;
      }
      if (showRegisterModal) {
        e.preventDefault();
        setShowRegisterModal(false);
        setRegisterInitialData(null);
        return;
      }
      if (errandApplyPaymentCtx) {
        e.preventDefault();
        setErrandApplyPaymentCtx(null);
        return;
      }
      if (listDetailOpen) {
        e.preventDefault();
        closeListDetail();
        return;
      }
      if (errandCompletedDetailOrigin) {
        e.preventDefault();
        setErrandCompletedDetailOrigin(null);
        setErrandCompletedDetailMatchRow(null);
        return;
      }
      if (matchTabOverlayOpen) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('ilkkun-errand-match-close-overlay'));
      }
    };
    window.addEventListener('ilkkun-android-back', onAndroidBack);
    return () => window.removeEventListener('ilkkun-android-back', onAndroidBack);
  }, [
    showRegisterModal,
    errandApplyPaymentCtx,
    matchingJob,
    errandCompletedDetailOrigin,
    matchTabOverlayOpen,
    setErrandApplyPaymentCtx,
    listDetailOpen,
    closeListDetail,
    aiProposalOpen,
  ]);

  useEffect(() => {
    void import('./ErrandRegisterModal');
  }, []);

  const openNewRegisterModal = useCallback(() => {
    setRegisterInitialData(null);
    setShowRegisterModal(true);
  }, []);

  const patchErrandListing = useCallback(async (id: string | number, patch: Record<string, unknown>) => {
    const updated = await errandRepo.updateErrandListing({
      id: String(id),
      ...patch,
    } as Parameters<typeof errandRepo.updateErrandListing>[0]);
    setItems((prev) =>
      filterOutDeletedJobs(
        prev.map((row) =>
          String(getItemId(row)) === String(id) ? { ...row, ...updated } : row,
        ) as Record<string, unknown>[],
      ) as any[],
    );
    setMatchingJob((cur) =>
      cur && String(getItemId(cur)) === String(id) ? { ...cur, ...updated } : cur,
    );
  }, []);

  const handleErrandListCardMatching = useCallback(
    (job: Record<string, unknown>, entrySource: 'list' | null) => {
      if (typeof document !== 'undefined') {
        const active = document.activeElement;
        if (active instanceof HTMLElement) active.blur();
      }
      setMatchingJob(job);
      setErrandListApplyEntrySource(entrySource);
    },
    [],
  );

  const handleErrandListCardEdit = useCallback((item: Record<string, unknown>) => {
    setRegisterInitialData(item);
    setShowRegisterModal(true);
  }, []);

  const handleErrandEditFromDetail = useCallback((job: Record<string, unknown>) => {
    setMatchingJob(null);
    setErrandListApplyEntrySource(null);
    handleErrandListCardEdit(job);
  }, [handleErrandListCardEdit]);

  /**
   * 등록글 삭제 — 서버에 없는 유령 행(404)은 **이미 삭제된 것으로 처리**한다.
   * 로컬 목록·캐시에만 남은 행을 지우지 못해 같은 오류가 반복되는 것을 막는다.
   */
  const handleErrandCancelFromDetail = useCallback(
    async (job: Record<string, unknown>) => {
      const id = String(getItemId(job) || '').trim();
      if (!id) return;
      const dropLocally = () => {
        markJobDeletedLocally(id);
        setItems((prev) =>
          (prev as Record<string, unknown>[]).filter((row) => String(getItemId(row)) !== id) as any[],
        );
        setMatchingJob(null);
        setErrandListApplyEntrySource(null);
      };
      try {
        await errandRepo.deleteErrandListing(id);
        dropLocally();
        await reloadErrandList({ bustLiveCache: true });
      } catch (e) {
        if (Number((e as { status?: number })?.status) === 404) {
          dropLocally();
          await reloadErrandList({ bustLiveCache: true });
          return;
        }
        console.error('[ErrandPageMain] cancel listing failed', e);
        showAppAlert('삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
    },
    [reloadErrandList],
  );

  const chatPageEnabled = useMenuChatPageEnabled({
    pageTitle: ERRAND_CATEGORY_CANONICAL,
    authUserId,
    userName,
  });
  useMenuChatPageTabGuard({
    chatPageEnabled,
    activeTab: errandTab,
    setActiveTab: setErrandTab,
    chatTabId: 'chat',
    fallbackTab: 'list',
  });

  const handleErrandTabChange = useCallback(
    (tab: ErrandTabId) => {
      const next = guardMenuChatTabChange(tab, 'chat', chatPageEnabled);
      if (next) setErrandTab(next);
    },
    [chatPageEnabled],
  );
  useMenuChatTabFromPush(ERRAND_CATEGORY_CANONICAL, () => {
    if (chatPageEnabled) setErrandTab('chat');
  });
  const { onTouchStart, onTouchEnd } = useMenuThreeTabSwipe({
    activeTab: errandTab,
    onChange: handleErrandTabChange,
    enabled: !showRegisterModal && !listDetailOpen && !errandCompletedDetailOrigin && !matchTabOverlayOpen,
  });
  const tabSlide = useTabSlideTransition(
    Math.max(0, ['list', 'match', 'chat'].indexOf(String(errandTab))),
  );
  const { chatConversationOpen, onConversationOpenChange } = useMenuChatConversationOpen();
  const chatUnread = useMenuChatUnread(
    listErrandTradeRoomsForUser,
    authUserId,
    ERRAND_CATEGORY_CANONICAL,
    userName,
    chatPageEnabled,
  );
  const hideMenuTabBar =
    (errandTab === 'chat' && chatConversationOpen) || listDetailOpen;

  if (!isErrandPage) return null;

  const listTabPanelClass = listDetailOpen
    ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden'
    : MOBILE_LIST_PAGE_TAB_PANEL;
  const matchTabPanelClass = 'flex min-h-0 flex-1 flex-col pt-1 pb-24';

  /**
   * 심부름 목록 탭에는 「원글(등록글)」만 노출한다.
   * 신청 시 주입되는 매칭내역(MH, isMatchHistory) 행은 심부름진행(매칭) 탭 전용이므로
   * 목록에서 제외한다 — 이게 없으면 매칭 직후 MH 카드가 목록 페이지에 함께 떠버린다.
   */
  const visibleListItems = useMemo(
    () =>
      items.filter(
        (item: any) =>
          !isErrandCompletedOriginRow(item) &&
          !isErrandMatchHistoryRow(item),
      ),
    [items],
  );

  const filteredListItems = useMemo(() => {
    if (addrSido === '전국') return visibleListItems;
    return visibleListItems.filter((item: any) => {
      const addr = resolveErrandListingAddress(item as Record<string, unknown>);
      if (!addr.includes(addrSido)) return false;
      if (addrGungu !== '전체' && !addr.includes(addrGungu)) return false;
      return true;
    });
  }, [visibleListItems, addrSido, addrGungu]);

  return (
    <CalmLuxuryLayout plainBackground className="ilkkun-errand-page-shell flex min-h-0 flex-col bg-[#020617]">
      <MobileAppTopBar
        pageTitle={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu?.(true)}
        stickyHeader={false}
        className={`z-[60] shrink-0 ${ERRAND_HEADER_CONTAINER}`}
        titleClassName={ERRAND_HEADER_THEME.title}
        userClassName={ERRAND_HEADER_THEME.user}
        hidePageTitleBar
      />
      {!hideMenuTabBar ? (
      <div className="shrink-0">
        <MenuThreeTabBar
          tabs={getMenuThreeTabDefs(title)}
          activeTab={errandTab}
          onChange={handleErrandTabChange}
          chatBadge={chatUnread}
          chatTabEnabled={chatPageEnabled}
        />
        {errandTab === 'list' ? (
          <PageUnderNoticeAdStrip
            pageAdSlotKey={subPageTitleToPageAdSlot(title) ?? undefined}
            adCarouselAutoPlay={adCarouselLive}
          />
        ) : null}
      </div>
      ) : null}

      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden touch-pan-y"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          key={tabSlide.slideKey}
          className={`flex min-h-0 flex-1 flex-col overflow-x-hidden touch-pan-y scrollbar-hide [-webkit-overflow-scrolling:touch] ${
            listDetailOpen
              ? 'overflow-hidden overscroll-none'
              : `overflow-y-auto overscroll-none ${tabSlide.className}`
          }`}
        >
          {errandTab === 'list' && !listDetailOpen ? <PageNoticeBanner pageTitle={title} dense /> : null}

          {errandTab === 'list' ? (
            <div className={listTabPanelClass}>
              <div
                className={`${ERRAND_PAGE_CONTENT_SLOT}${
                  listDetailOpen ? ' pointer-events-none select-none' : ''
                }`}
              >
                <ErrandAiAutoDispatchToggle
                  enabled={errandAiAutoDispatchEnabled}
                  enableBusy={errandAiEnableBusy}
                  adminDisabled={errandAiAdminDisabled}
                  onEnable={() => void enableErrandAiAutoDispatch()}
                  onDisable={() => disableErrandAiAutoDispatch()}
                />
                <ErrandListPageFilters
                  addrSido={addrSido}
                  addrGungu={addrGungu}
                  onAddrSidoChange={setAddrSido}
                  onAddrGunguChange={setAddrGungu}
                />
                {loading ? (
                  <div className="flex items-center justify-center py-20">
                    <div className="text-sm text-white/60">로딩 중...</div>
                  </div>
                ) : filteredListItems.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm text-white/40">
                      {visibleListItems.length === 0
                        ? '등록된 심부름 목록이 없습니다'
                        : '선택한 지역에 해당하는 심부름이 없습니다'}
                    </p>
                  </div>
                ) : (
                  <div className={MOBILE_LISTING_LIST_STACK}>
                    {filteredListItems
                      .map((item: any) => (
                        <ErrandOriginListCard
                          key={errandOriginListCardKey(item)}
                          item={item}
                          items={items}
                          title={title}
                          userName={userName || ''}
                          authUserId={authUserId}
                          onOpenMatching={handleErrandListCardMatching}
                          onEditItem={handleErrandListCardEdit}
                          onOpenCompletedDetail={(origin) => setErrandCompletedDetailOrigin(origin)}
                        />
                      ))}
                  </div>
                )}
              </div>
              <Suspense fallback={null}>
                <ErrandMatchingModal
                  key={`standard-detail-${String(getItemId(matchingJob) || '')}`}
                  isOpen={listDetailOpen}
                  onClose={closeListDetail}
                  targetJob={matchingJob}
                  listPageTitle={title}
                  userName={userName || ''}
                  authUserId={authUserId}
                  displayLoginName={displayLoginName}
                  setCurrentView={setCurrentView}
                  onOpenMenu={() => toggleMenu?.(true)}
                  layoutMode="belowAppTopBar"
                  onErrandApply={(job, digits) => { void handleErrandApplyToMatchHistory(job, digits); }}
                  onPatchJob={(id, patch) => patchErrandListing(id, patch)}
                  onEditErrandListing={handleErrandEditFromDetail}
                  onCancelErrandListing={handleErrandCancelFromDetail}
                  allItems={items}
                  errandUserAlreadyApplied={errandUserAlreadyApplied}
                />
              </Suspense>
            </div>
          ) : null}

          {errandTab === 'match' ? (
            <div className={matchTabPanelClass}>
              <ErrandMatchTab
                userName={userName}
                userRole={userRole}
                authUserId={authUserId}
                active
                onMenuClick={onMenuClick}
                setCurrentView={setCurrentView}
                toggleMenu={toggleMenu}
                onGoToMatchTab={() => setErrandTab('match')}
                onBlockingOverlayChange={setMatchTabOverlayOpen}
              />
            </div>
          ) : null}

          {errandTab === 'chat' ? (
            <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${MOBILE_CHAT_PAGE_BG}`}>
              <ErrandChatTab
                userName={userName}
                userRole={userRole}
                authUserId={authUserId}
                active
                onConversationOpenChange={onConversationOpenChange}
              />
            </div>
          ) : null}
        </div>
      </div>

      {errandTab === 'list' && typeof window !== 'undefined' ? (
        <DraggableFixedButton
          storageKey={menuScopedLocalKey(title, 'register_fab_errand_v1')}
          fabWidth={56}
          fabHeight={56}
          defaultLeft={Math.min(window.innerWidth - 56 - 6, 16 + 56 + 10)}
          defaultBottom={72}
          zIndex={222}
          title="등록"
          ariaLabel={`${title} 등록(드래그 가능)`}
          /** backdrop-blur 제거 — 목록 스크롤마다 블러 재계산으로 발열·랙 유발 */
          className="pointer-events-auto flex select-none items-center justify-center rounded-2xl border-2 border-amber-500/80 bg-slate-950 shadow-[0_10px_32px_rgba(0,0,0,0.5)] text-amber-50 active:scale-[0.97] transition-transform"
          onClick={openNewRegisterModal}
          onGestureStart={() => {
            unlockRegistrationAudioForGesture();
            void import('./ErrandRegisterModal');
          }}
          concealed={showRegisterModal || listDetailOpen}
        >
          <Plus
            size={26}
            strokeWidth={2.25}
            className="text-amber-100/95 drop-shadow-[0_0_10px_rgba(245,158,11,0.35)]"
          />
        </DraggableFixedButton>
      ) : null}

      {/* Modals */}
      <Suspense fallback={null}>
        <ErrandCompletedDetailModal
          isOpen={!!errandCompletedDetailOrigin}
          origin={errandCompletedDetailOrigin}
          matchRow={errandCompletedDetailMatchRow}
          onClose={() => { setErrandCompletedDetailOrigin(null); setErrandCompletedDetailMatchRow(null); }}
        />
      </Suspense>
      <Suspense fallback={null}>
        <PointPaymentConfirmModal
          isOpen={!!errandApplyPaymentCtx}
          title={recruitMatchPaymentTitle(ERRAND_CATEGORY_CANONICAL)}
          subtitle="건당매칭비용은 결제 즉시 차감되며, 신청자가 매칭 신청을 취소하면 자동 환급됩니다."
          confirmPaidLabel="결제매칭"
          variant="feeCharge"
          categoryLabel={ERRAND_CATEGORY_CANONICAL}
          feeRowLabel="건당매칭비용"
          amount={getMenuFee(ERRAND_CATEGORY_CANONICAL).applyFee}
          onCancel={() => setErrandApplyPaymentCtx(null)}
          onConfirm={confirmErrandApplyPointPayment}
        />
      </Suspense>

      <Suspense
        fallback={
          <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/95 register-modal-overlay-enter">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400/25 border-t-amber-300" />
          </div>
        }
      >
        <ErrandRegisterModal
          isOpen={showRegisterModal}
          onClose={() => {
            setShowRegisterModal(false);
            setRegisterInitialData(null);
          }}
          userRole={userRole}
          userName={userName || ''}
          onRegister={async (data) => {
            try {
              let saved: Record<string, unknown> = data as Record<string, unknown>;
              if (data.id) {
                saved = (await errandRepo.updateErrandListing(data)) as Record<string, unknown>;
              } else {
                saved = (await errandRepo.createErrandListing(data)) as Record<string, unknown>;
              }
              /** 목록을 먼저 반영한 뒤 모달 닫기 — 로딩 풀스크린·탭 리마운트 깜박임 방지 */
              const sid = String(getItemId(saved) || getItemId(data) || '').trim();
              listReloadHoldUntilRef.current = Date.now() + 12_000;
              const stamped = mergeErrandListOriginWithLocalPrev(
                data as Record<string, unknown>,
                saved as Record<string, unknown>,
              );
              stamped._localUpdatedAt = Date.now();
              setItems((prev) => {
                const next = Array.isArray(prev) ? [...prev] : [];
                if (sid) {
                  const idx = next.findIndex((r) => String(getItemId(r)) === sid);
                  if (idx >= 0) next[idx] = { ...next[idx], ...stamped };
                  else next.unshift(stamped);
                } else {
                  next.unshift(stamped);
                }
                return filterOutDeletedJobs(next as Record<string, unknown>[]) as any[];
              });
              setShowRegisterModal(false);
              setRegisterInitialData(null);
              if (!data.id) playRecruitRegisterSubmitMp3AfterUiCommit();
              /** 저장 응답을 이미 로컬 목록에 반영했으므로 refetch하지 않는다.
               * 등록 직후 로딩 상태·전체 카드 재생성으로 생기던 화면 깜빡임을 방지한다. */
            } catch (e) {
              console.error('[ErrandPageMain] register failed', e);
              /**
               * 사유를 그대로 보여준다 — 등록비 결제 필요(402) 등을 「등록 실패」로 뭉개면
               * 결제는 됐는데 글은 없는 상태를 사용자가 알 수 없다. 모달은 열어 둔 채라
               * 재시도 시 같은 결제 건이 재사용된다(중복 차감 없음).
               */
              const msg = String((e as { message?: unknown })?.message || '').trim();
              showAppAlert(msg ? `등록에 실패했습니다.\n${msg}` : '등록에 실패했습니다.');
            }
          }}
          onDelete={async (id) => {
            const sid = String(id ?? '').trim();
            const closeAndDrop = () => {
              if (sid) {
                markJobDeletedLocally(sid);
                setItems((prev) =>
                  (prev as Record<string, unknown>[]).filter(
                    (row) => String(getItemId(row)) !== sid,
                  ) as any[],
                );
              }
              setShowRegisterModal(false);
              setRegisterInitialData(null);
            };
            try {
              await errandRepo.deleteErrandListing(sid);
              closeAndDrop();
              await reloadErrandList({ bustLiveCache: true });
            } catch (e) {
              /** 서버에 없는 행은 이미 삭제된 것으로 본다 — 로컬만 정리 */
              if (Number((e as { status?: number })?.status) === 404) {
                closeAndDrop();
                await reloadErrandList({ bustLiveCache: true });
                return;
              }
              console.error('[ErrandPageMain] delete failed', e);
              showAppAlert('삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
            }
          }}
          initialData={registerInitialData}
          pageTitle={title}
        />
      </Suspense>
    </CalmLuxuryLayout>
  );
}
