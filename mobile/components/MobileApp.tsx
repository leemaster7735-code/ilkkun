
import React, { useReducer, useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense, useSyncExternalStore, type CSSProperties } from "react";
import { UserRole, AppView, UserRegistrationData } from "../types";
import { useAuth, readStoredAuthUser } from "../context/AuthContext";
import { useMatchRealtime } from "../hooks/useMatchRealtime";
import {
  AppRealtimeDemandProvider,
} from "../context/AppRealtimeDemandContext";
import { useMobileAppUpdateCheck } from "../hooks/useMobileAppUpdateCheck";
import { syncFcmAfterAppResume } from "../services/notification/fcmRegistration";
import {
  ensureAppForegroundListeners,
  subscribeAppForeground,
} from "../services/realtime/appForegroundState";
import {
  TRADE_CHAT_BC,
  sumUnreadAdminSupportTrade,
  getUnreadCountForRoom,
  resolveMySenderIdForRoom,
} from "../services/menuIsolation/menuTradeChatShellApi";
import { hasActiveMemberTradeProgress, listMemberTradeRoomsForPoll } from "../services/menuIsolation/userMemberTradeChatPollEligibility";
import { notifyMemberIncomingMessage, notifyUnreadMessageReminder, pushService } from "../services/notification/pushService";
import { USE_MOCK_FLAG } from "../services/guin/guinRepoAccess";
import { syncMockRepoPageScope } from "../services/mock/mockRepos";
import { subscribeToEvent, EVENT_TOPICS, OPERATOR_CHAT_PAGE_TITLE, isOperatorChatHomeMenuLabel } from "@ilkkun/api";
import { syncMemberAdminConsultFromV2, syncMemberAdInquiryConsultFromV2 } from "../services/api/messagesV2MemberSync";
import {
  openChatViewFromNotification,
  type ChatNotificationOpenDetail,
} from "../services/chat/openChatFromNotification";

import { IlkkunRocketSplashLogo } from '@ilkkun/rocket-brand';
import LoginView from "./mobile/views/LoginView";
import RoleSelectView from "./mobile/views/RoleSelectView";
import SignUpView from "./mobile/views/SignUpView";
import MobileDashboard from "./mobile/views/MobileDashboard";
import ViewRouteFallback from "./mobile/common/ViewRouteFallback";
import AdminDepositSettingsPanel from "./AdminDepositSettingsPanel";
import type { TradeChatOpenPayload } from "./mobile/views/TradeChatView";
import { schedulePrefetchCommonViewsWhenIdle } from "../utils/prefetchMobileViews";
import { auditErrandAiNativeRiderOnColdStart } from "../services/errand/errandAiNativeRiderColdStartAudit";
import { logBannerDebug } from "../services/debug/bannerDebug";
import { RealtimeClient } from "../services/realtime";
import {
  getMobileChatBackgroundBulkPullMax,
} from "../constants/mobileTiming";
import { startBatterySaverAutoDetect } from "../services/utils/batterySaverStore";
import { fetchMobileHomeMenuCounts } from "../services/home/mobileHomeMenuCounts";

import SideMenu from "./mobile/modals/SideMenu";
const GuinPageMain = lazy(() => import("./guin/GuinPageMain"));
const GujikPageMain = lazy(() => import("./gujik/GujikPageMain"));
const DailyPageMain = lazy(() => import("./daily/DailyPageMain"));
const AlbaPageMain = lazy(() => import("./alba/AlbaPageMain"));
const AuctionPageMain = lazy(() => import("./mobile/auction/AuctionPageMain"));
const StorePageMain = lazy(() => import("./mobile/store/StorePageMain"));
const ErrandPageMain = lazy(() => import("./mobile/errand/ErrandPageMain"));
import ErrandAiDispatchHostGate from "./mobile/errand/ErrandAiDispatchHostGate";
import { dispatchErrandTabSwitch } from "./mobile/errand/errandTabNav";
const SubPageViewSettings = lazy(() => import("./mobile/views/SubPageViewSettings"));
const SubPageViewNotice = lazy(() => import("./mobile/views/SubPageViewNotice"));
const SubPageViewHistory = lazy(() => import("./mobile/views/SubPageViewHistory"));
const MyInfoView = lazy(() => import("./mobile/views/MyInfoView"));
const PaymentView = lazy(() => import("./mobile/views/PaymentView"));
const CommunityPageMain = lazy(() => import("./community/CommunityPageMain"));
const TradeChatView = lazy(() =>
  import("./mobile/views/TradeChatView").then((m) => ({ default: m.default })),
);
const MatdaematPageMain = lazy(() => import("./matdaemat/MatdaematPageMain"));
const RealtimeMonitorView = lazy(() => import("./mobile/views/RealtimeMonitorView"));
import AppAlertHost from "./common/AppAlertHost";
import FeePaymentPromptHost from "./mobile/modals/FeePaymentPromptHost";
import ToastHost from "./common/ToastHost";
import MobileSiteInboxFab from "./mobile/common/MobileSiteInboxFab";
import { isAppConfirmDialogOpen, resolveAppConfirm, showAppAlert, showAppConfirm } from "../services/ui/appAlertStore";

import { mobileUiReducer, initialMobileUiState } from "./mobile/state/mobileUiReducer";
import { SoundProvider } from "../context/SoundContext"; // SoundProvider import
import {
  clearCurrentLoginId,
  readCurrentLoginId,
  writeCurrentLoginId,
} from "../services/profile/memberProfileStore";
import { unlockErrandAiProposalAudioForGesture } from "../services/ui/playRegistrationSound";
import { isSimulatorVhMode, isRealMobileShell } from "../utils/deviceViewport";
import { safeCapacitorIsNativeAppShell } from "../services/utils/capacitorSafe";
import { resolvePostLoginView } from "../services/native/nativePermissionSetup";
import { scheduleNativePermissionSetupAlerts } from "../services/native/nativePermissionSetupAlerts";
import { setListPagePersistenceLabel } from "../services/storage/listPageScope";
import { syncPageNoticesFromServer } from "../services/pageNotices/pageNoticeStore";
import {
  clearListingFeeCaches,
  syncListingCategoryRulesFromServer,
  syncMatchFeeRulesFromServer,
} from "../services/listingFee";
import { syncErrandAiDispatchConfigFromServer } from "../services/errand/errandAiDispatchConfigApi";
import {
  getErrandAiUiSnapshot,
  subscribeErrandAiRuntimeUi,
} from "../services/errand/errandAiAutoDispatchRuntime";
import { hasAppRealtimeDemand } from "../services/runtime/appRealtimeDemand";
import { performUnifiedLogout } from "../services/auth/performUnifiedLogout";
import {
  resolveLoggedOutHardwareBack,
  resolveLoggedOutView,
  sanitizeDisplayLoginName,
} from "../services/auth/loggedOutNavigation";
import { registerUnifiedLogoutSystemHandler } from "../services/auth/unifiedLogoutBridge";
import { subscribeMhWakeSignal } from "../services/runtime/mhWakeBus";
import { bustActiveMemberTradeProgressCache, subscribeMemberTradeProgressInvalidate } from "../services/menuIsolation/menuActiveProgressTradeChat";
import {
  clearAppIdleDocumentState,
  syncAppIdleDocumentState,
} from "../services/runtime/syncAppIdleDocumentState";
import { isErrandCategoryRow } from "@ilkkun/errand-rules";
import { isLegacyIntegratedMatchHistoryRoute } from "./mobile/constants/matchHistoryPageTitle";
import { isClosureAuctionSubPageTitle } from "../utils/closureAuctionPage";
const MatdaematPromoAdModal = lazy(() => import("./matdaemat/MatdaematPromoAdModal"));
import { isMatdaematPromoSuppressed } from "../services/matdaemat/matdaematPromoDismiss";
import {
  COMPLEX_EMPLOYER_LIGHT_EVENT,
  type ComplexEmployerLightEventDetail,
} from "./mobile/constants/complexEmployerLightTheme";

interface MobileAppProps {
  currentView: AppView;
  setCurrentView: (view: AppView) => void;

  setUserRole: (role: UserRole) => void;
  userRole: UserRole | null;

  onUserSignup?: (data: UserRegistrationData) => void;
  onAdminLogin?: () => void; // 어드민 전환 콜백 추가
}

const MobileApp: React.FC<MobileAppProps> = (props) => {
  const [userName, setUserName] = useState("");
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const [userLoginId, setUserLoginIdState] = useState(() =>
    typeof window !== "undefined" ? readCurrentLoginId() : "",
  );

  const setUserLoginId = useCallback((id: string) => {
    setUserLoginIdState(id);
    writeCurrentLoginId(id);
  }, []);

  const [loginSurfaceKey, setLoginSurfaceKey] = useState(0);
  const [complexEmployerLightFab, setComplexEmployerLightFab] = useState(false);
  const [matdaematPromoOpen, setMatdaematPromoOpen] = useState(false);
  const normalizeDisplayName = (name: string) =>
    String(name || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();

  const auth = useAuth();

  /** 네이티브 APK/IPA — 서버 최신 버전과 비교 후 Play/App Store 업데이트 안내 */
  useMobileAppUpdateCheck(true);

  /** Phase 2 — Native pending AI FCM · 포그라운드 복귀 시 Overlay 주입 */
  useEffect(() => {
    if (!auth.user?.id) return;
    ensureAppForegroundListeners();
    void syncFcmAfterAppResume();
    const unsub = subscribeAppForeground((fg) => {
      if (fg) void syncFcmAfterAppResume();
    });
    return () => unsub();
  }, [auth.user?.id]);

  /** Phase C — AI 세션 OFF인데 네이티브 FGS 찌꺼기 정리 (콜드 스타트 1회) */
  useEffect(() => {
    void auditErrandAiNativeRiderOnColdStart();
  }, []);

  /** 저배터리(≤30%·충전 중 아님) → 폴링·GPS 주기 ×3 */
  useEffect(() => {
    const stop = startBatterySaverAutoDetect();
    return () => stop();
  }, []);

  /** 로그인 후 idle chunk 선로드 — APK는 스킵(발열·메모리), 웹만 경량 prefetch */
  useEffect(() => {
    if (!auth.user?.id) return;
    schedulePrefetchCommonViewsWhenIdle();
  }, [auth.user?.id]);

  /** 브라우저 기본 alert/confirm → AppAlertHost 커스텀 팝업 */
  useEffect(() => {
    const nativeAlert = window.alert.bind(window);
    window.alert = (message?: unknown) => {
      const text = String(message ?? '').trim();
      if (!text) return;
      if (/fcmTokens\s*=/i.test(text) || /fcmToken registered/i.test(text)) {
        console.info('[window.alert-suppressed]', text.slice(0, 200));
        return;
      }
      showAppAlert(text);
    };
    return () => {
      window.alert = nativeAlert;
    };
  }, []);

  /** 홈·서브페이지 배너는 각 화면에서 1회만 sync — 여기서는 공지·등록료 규칙만 */
  useEffect(() => {
    if (!auth.user?.id) return;
    let cancelled = false;
    const runNotices = () => {
      if (cancelled) return;
      void syncPageNoticesFromServer();
      clearListingFeeCaches();
      void syncListingCategoryRulesFromServer({ force: true });
      void syncMatchFeeRulesFromServer({ force: true });
      void syncErrandAiDispatchConfigFromServer({ force: true });
    };
    const t1 = window.setTimeout(runNotices, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(t1);
    };
  }, [auth.user?.id]);

  /** 탭 복귀 시 공지 재동기화(PC 관리자 저장 반영) */
  useEffect(() => {
    let debounce: number | null = null;
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      if (debounce != null) window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        debounce = null;
        void syncPageNoticesFromServer();
        void syncListingCategoryRulesFromServer({ force: true });
        void syncMatchFeeRulesFromServer({ force: true });
        void syncErrandAiDispatchConfigFromServer({ force: true });
      }, 400);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (debounce != null) window.clearTimeout(debounce);
    };
  }, []);

  /** 매물 1:1 채팅 알림 (로그인 회원 id 기준) */
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(TRADE_CHAT_BC);
    const seen = new Set<string>();
    try {
      const raw = sessionStorage.getItem('ilkkun_trade_notify_seen');
      if (raw) {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) arr.forEach((id) => typeof id === 'string' && seen.add(id));
      }
    } catch {
      /* ignore */
    }
    bc.onmessage = (ev: MessageEvent) => {
      const { message, buyerUserId, sellerSideId } = ev.data || {};
      if (!message?.id) return;
      const uid = auth?.user?.id;
      if (!uid) return;
      if (message.senderId === uid) return;
      if (uid !== buyerUserId && uid !== sellerSideId) return;
      if (seen.has(message.id)) return;
      seen.add(message.id);
      try {
        sessionStorage.setItem('ilkkun_trade_notify_seen', JSON.stringify([...seen].slice(-200)));
      } catch {
        /* ignore */
      }
      const bodyLine = '새로운 메세지가 있습니다';
      notifyMemberIncomingMessage(String(message.id), { title: '일꾼', bodyLine });
    };
    return () => {
      try {
        bc.close();
      } catch {
        /* ignore */
      }
    };
  }, [auth?.user?.id]);

  /** 운영관리자·매칭 채팅 미읽음 감시 — 채팅방 밖·다른 화면·백그라운드에서 푸시·알림음 (해당 방 보는 중만 suppress) */
  useEffect(() => {
    const uid = auth?.user?.id;
    if (!uid) return;
    let cancelled = false;
    let remindTimer: number | null = null;
    let pollWakeTimer: number | null = null;
    const pendingSince = new Map<string, number>();
    const reminded = new Set<string>();
    const prevUnreadByRoom = new Map<string, number>();
    const notifiedMsgIds = new Set<string>();
    const CHAT_POLL_MAP_MAX = 120;

    const capChatPollMaps = () => {
      if (prevUnreadByRoom.size > CHAT_POLL_MAP_MAX) {
        const keys = [...prevUnreadByRoom.keys()].slice(0, prevUnreadByRoom.size - CHAT_POLL_MAP_MAX);
        for (const k of keys) prevUnreadByRoom.delete(k);
      }
      if (pendingSince.size > CHAT_POLL_MAP_MAX) {
        const keys = [...pendingSince.keys()].slice(0, pendingSince.size - CHAT_POLL_MAP_MAX);
        for (const k of keys) pendingSince.delete(k);
      }
    };

    const clearRemind = () => {
      if (remindTimer != null) {
        window.clearTimeout(remindTimer);
        remindTimer = null;
      }
    };

    const clearPollWake = () => {
      if (pollWakeTimer != null) {
        window.clearTimeout(pollWakeTimer);
        pollWakeTimer = null;
      }
    };

    const clearPoll = () => {};

    const armRemind = () => {
      clearRemind();
      if (pendingSince.size === 0) return;
      remindTimer = window.setTimeout(() => {
        remindTimer = null;
        if (cancelled) return;
        const now = Date.now();
        for (const [key, since] of [...pendingSince.entries()]) {
          if (now - since < 3 * 60 * 1000) continue;
          if (reminded.has(key)) {
            pendingSince.delete(key);
            continue;
          }
          reminded.add(key);
          pendingSince.delete(key);
          notifyUnreadMessageReminder(`bg:${key}`, { roomKey: key });
        }
        armRemind();
      }, 15_000);
    };

    const noteRoomUnread = (roomKey: string, unread: number, title: string) => {
      const prev = prevUnreadByRoom.get(roomKey) ?? 0;
      prevUnreadByRoom.set(roomKey, unread);
      if (unread > 0) {
        if (!pendingSince.has(roomKey)) {
          pendingSince.set(roomKey, Date.now());
        }
        if (unread > prev) {
          notifyMemberIncomingMessage(`bg-unread:${roomKey}:${unread}:${Date.now()}`, {
            title,
            bodyLine: '새로운 메세지가 있습니다',
            roomKey,
          });
        }
      } else {
        pendingSince.delete(roomKey);
        reminded.delete(roomKey);
      }
    };

    const viewer = (): { authUserId: string; userName?: string } => ({
      authUserId: uid,
      userName: userNameRef.current,
    });

    const tick = async () => {
      if (cancelled) return;
      const pollViewer = viewer();
      if (!hasAppRealtimeDemand(pollViewer)) {
        clearPoll();
        return;
      }
      /** 진행 중 매칭·심부름·거래 건 없음 — HTTP 폴링 틱 차단(SSE·화면 구독만) */
      if (!hasActiveMemberTradeProgress(pollViewer)) {
        clearPoll();
        return;
      }
      try {
        const { getActiveViewingTradeRoomKey } = await import('../services/chat/activeTradeChatRoom');
        const viewing = getActiveViewingTradeRoomKey();
        const adminResult = await syncMemberAdminConsultFromV2(uid).catch(() => null);
        const adInqResult = await syncMemberAdInquiryConsultFromV2(uid).catch(() => null);
        if (adminResult?.newAdminMessageIds?.length) {
          for (const mid of adminResult.newAdminMessageIds) {
            if (notifiedMsgIds.has(mid)) continue;
            notifiedMsgIds.add(mid);
            notifyMemberIncomingMessage(mid, {
              title: '운영관리자',
              bodyLine: '새로운 메세지가 있습니다',
              roomKey: adminResult.roomKey,
            });
          }
          if (notifiedMsgIds.size > 200) {
            const keep = [...notifiedMsgIds].slice(-100);
            notifiedMsgIds.clear();
            keep.forEach((id) => notifiedMsgIds.add(id));
          }
        }
        if (adminResult?.roomKey) {
          const unread = getUnreadCountForRoom(adminResult.roomKey, uid, uid);
          const prev = prevUnreadByRoom.get(adminResult.roomKey) ?? 0;
          prevUnreadByRoom.set(adminResult.roomKey, unread);
          if (unread > 0) {
            if (!pendingSince.has(adminResult.roomKey)) {
              pendingSince.set(adminResult.roomKey, Date.now());
            }
            if (
              unread > prev &&
              !(adminResult.newAdminMessageIds && adminResult.newAdminMessageIds.length)
            ) {
              notifyMemberIncomingMessage(
                `bg-admin:${adminResult.roomKey}:${unread}:${Date.now()}`,
                {
                  title: '운영관리자',
                  bodyLine: '새로운 메세지가 있습니다',
                  roomKey: adminResult.roomKey,
                },
              );
            }
          } else {
            pendingSince.delete(adminResult.roomKey);
            reminded.delete(adminResult.roomKey);
          }
        }
        if (adInqResult?.newAdminMessageIds?.length) {
          for (const mid of adInqResult.newAdminMessageIds) {
            if (notifiedMsgIds.has(mid)) continue;
            notifiedMsgIds.add(mid);
            notifyMemberIncomingMessage(mid, {
              title: '운영관리자',
              bodyLine: '새로운 메세지가 있습니다',
              roomKey: adInqResult.roomKey,
            });
          }
        }
        if (adInqResult?.roomKey) {
          const unread = getUnreadCountForRoom(adInqResult.roomKey, uid, uid);
          const prev = prevUnreadByRoom.get(adInqResult.roomKey) ?? 0;
          prevUnreadByRoom.set(adInqResult.roomKey, unread);
          if (unread > 0) {
            if (!pendingSince.has(adInqResult.roomKey)) {
              pendingSince.set(adInqResult.roomKey, Date.now());
            }
            if (
              unread > prev &&
              !(adInqResult.newAdminMessageIds && adInqResult.newAdminMessageIds.length)
            ) {
              notifyMemberIncomingMessage(
                `bg-adinq:${adInqResult.roomKey}:${unread}:${Date.now()}`,
                {
                  title: '운영관리자',
                  bodyLine: '새로운 메세지가 있습니다',
                  roomKey: adInqResult.roomKey,
                },
              );
            }
          } else {
            pendingSince.delete(adInqResult.roomKey);
            reminded.delete(adInqResult.roomKey);
          }
        }

        const rooms = listMemberTradeRoomsForPoll(pollViewer);
        capChatPollMaps();
        if (rooms.length === 0) {
          clearPoll();
          armRemind();
          return;
        }

        // 활성 매칭·진행 메뉴(guin 등)의 1:1 방만 bulk pull·미읽음 스캔
        const owned: string[] = [];
        const sseConnected = RealtimeClient.instance.isSseConnected;
        const hidden =
          typeof document !== 'undefined' && document.visibilityState === 'hidden';
        // SSE 연결 시 bulk pull 생략 — 끊김·백그라운드에서만 제한적 pull
        if (!sseConnected) {
          const bulkMax = hidden ? getMobileChatBackgroundBulkPullMax() : 40;
          const pullTargets = [...rooms]
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
            .slice(0, bulkMax)
            .filter((meta) => !(viewing && meta.roomKey === viewing));
          if (pullTargets.length) {
            try {
              const { pullTradeChatRoomFromServer } = await import('../services/chat/tradeChatStore');
              await Promise.allSettled(
                pullTargets.map((meta) =>
                  pullTradeChatRoomFromServer(meta.roomKey, uid).catch(() => false),
                ),
              );
            } catch {
              /* ignore */
            }
          }
        }
        for (const meta of rooms) {
          if (viewing && meta.roomKey === viewing) continue;
          const mySid = resolveMySenderIdForRoom(meta, uid, owned);
          const unread = getUnreadCountForRoom(meta.roomKey, uid, mySid);
          noteRoomUnread(meta.roomKey, unread, '일꾼');
        }
        armRemind();
      } catch {
        /* ignore */
      }
    };

    const armPoll = () => {
      clearPoll();
      const pollViewer = viewer();
      /** 진행 MH 없음 — HTTP 채팅 폴링 중지 (AI OFF·MH 없음) */
      if (!hasActiveMemberTradeProgress(pollViewer)) {
        return;
      }
      /** 백그라운드에서는 채팅 폴링 완전 중지 — 복귀 시 onVis 가 재개 */
      const hidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (hidden) return;
      /** 주기 HTTP 없음 — SSE·MH wake·가시성 복귀 때 1회 tick */
      void tick();
    };

    /** MH sync + JOBS_LIST_REFRESH 가 연속 발행될 때 armPoll·tick 중복 실행 방지 */
    const onMemberChatPollWake = () => {
      if (pollWakeTimer != null) window.clearTimeout(pollWakeTimer);
      pollWakeTimer = window.setTimeout(() => {
        pollWakeTimer = null;
        onDemandSync();
      }, 400);
    };

    const onDemandSync = () => {
      bustActiveMemberTradeProgressCache();
      if (!hasActiveMemberTradeProgress(viewer())) {
        clearPoll();
        return;
      }
      armPoll();
    };

    armPoll();
    let lastAiSessionEnabled = getErrandAiUiSnapshot().sessionEnabled;
    const onAiSessionDemandMaybe = () => {
      const enabled = getErrandAiUiSnapshot().sessionEnabled;
      if (enabled === lastAiSessionEnabled) return;
      lastAiSessionEnabled = enabled;
      onDemandSync();
    };
    const unsubAiRuntime = subscribeErrandAiRuntimeUi(onAiSessionDemandMaybe);
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        clearPoll();
        clearRemind();
        return;
      }
      armPoll();
    };
    document.addEventListener('visibilitychange', onVis);
    const unsubMhWake = subscribeMhWakeSignal(onMemberChatPollWake);
    window.addEventListener('ilkkun_trade_chat_sse', onMemberChatPollWake);
    const unsubTradeChat = subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, onMemberChatPollWake);
    const unsubTradeUnread = subscribeToEvent(
      EVENT_TOPICS.TRADE_UNREAD_REFRESH,
      onMemberChatPollWake,
    );
    return () => {
      cancelled = true;
      unsubAiRuntime();
      clearPoll();
      clearPollWake();
      clearRemind();
      document.removeEventListener('visibilitychange', onVis);
      unsubMhWake();
      window.removeEventListener('ilkkun_trade_chat_sse', onMemberChatPollWake);
      unsubTradeChat();
      unsubTradeUnread();
    };
  }, [auth?.user?.id]);

  /** 채팅 푸시 — 웹만 여기서 권한 요청 (APK는 setupFcmAfterLogin 이 동의 창 담당) */
  useEffect(() => {
    if (!auth?.user?.id) return;
    void import('../services/utils/capacitorSafe').then(({ safeCapacitorIsNativeAppShell }) => {
      if (safeCapacitorIsNativeAppShell()) return;
      void pushService.requestPermission().catch(() => {});
    });
  }, [auth?.user?.id]);

  const [tradeUnreadTotal, setTradeUnreadTotal] = useState(0);
  const [homeMenuCounts, setHomeMenuCounts] = useState<Record<string, number>>({});

  const refreshHomeMenuCounts = useCallback(async () => {
    const uid = auth?.user?.id;
    if (!uid && !userName) {
      setHomeMenuCounts({});
      return;
    }
    try {
      const counts = await fetchMobileHomeMenuCounts({
        userName,
        authUserId: uid,
      });
      setHomeMenuCounts(counts);
    } catch {
      /* ignore */
    }
  }, [auth?.user?.id, userName]);

  const refreshHomeMenuCountsDebounced = useCallback(() => {
    const w = window as Window & { __ilkkunHomeCountsDebounce?: number };
    if (w.__ilkkunHomeCountsDebounce != null) {
      window.clearTimeout(w.__ilkkunHomeCountsDebounce);
    }
    w.__ilkkunHomeCountsDebounce = window.setTimeout(() => {
      w.__ilkkunHomeCountsDebounce = undefined;
      void refreshHomeMenuCounts();
    }, 1200);
  }, [refreshHomeMenuCounts]);

  /** 전역 「운영채팅」·메시지 버튼 — 운영관리자 상담(messages_v2) 미읽음만 */
  const refreshTradeUnread = useCallback(async (): Promise<number> => {
    const uid = auth?.user?.id;
    if (!uid) {
      setTradeUnreadTotal(0);
      return 0;
    }
    const total = sumUnreadAdminSupportTrade(uid);
    setTradeUnreadTotal((prev) => (prev === total ? prev : total));
    return total;
  }, [auth?.user?.id]);

  useEffect(() => {
    if (props.currentView === AppView.MOBILE_DASHBOARD) {
      refreshHomeMenuCountsDebounced();
    }
  }, [auth?.user?.id, userName, props.currentView, refreshHomeMenuCountsDebounced]);

  useEffect(() => {
    if (
      props.currentView === AppView.MOBILE_TRADE_CHAT ||
      props.currentView === AppView.MOBILE_DASHBOARD
    ) {
      void refreshTradeUnread();
    }
    if (props.currentView === AppView.MOBILE_DASHBOARD) {
      refreshHomeMenuCountsDebounced();
    }
  }, [props.currentView, refreshTradeUnread, refreshHomeMenuCountsDebounced]);

  useEffect(() => {
    const fnTrade = () => void refreshTradeUnread();
    const fnHome = () => {
      if (props.currentView !== AppView.MOBILE_DASHBOARD) return;
      refreshHomeMenuCountsDebounced();
    };
    const unsubUnread = subscribeToEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH, fnTrade);
    const unsubChat = subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, fnTrade);
    const unsubMhHome = subscribeMhWakeSignal(fnHome);
    window.addEventListener('storage', fnTrade);
    window.addEventListener('ilkkun_home_menu_counts_refresh', fnHome);
    return () => {
      unsubUnread();
      unsubChat();
      unsubMhHome();
      window.removeEventListener('storage', fnTrade);
      window.removeEventListener('ilkkun_home_menu_counts_refresh', fnHome);
      const w = window as Window & { __ilkkunHomeCountsDebounce?: number };
      if (w.__ilkkunHomeCountsDebounce != null) {
        window.clearTimeout(w.__ilkkunHomeCountsDebounce);
        w.__ilkkunHomeCountsDebounce = undefined;
      }
    };
  }, [refreshTradeUnread, refreshHomeMenuCountsDebounced, props.currentView]);

  const [state, dispatch] = useReducer(mobileUiReducer, {
    ...initialMobileUiState,
    currentView: props.currentView,
  });
  const viewHistoryRef = useRef<AppView[]>([]);
  const [pendingEditItem, setPendingEditItem] = useState<{ id: string | number; pageTitle: string } | null>(null);
  const [tradeChatOpen, setTradeChatOpen] = useState<TradeChatOpenPayload | null>(null);
  const consumeTradeChatOpen = useCallback(() => setTradeChatOpen(null), []);
  const currentViewRef = useRef<AppView>(props.currentView);
  const isAuthenticatedRef = useRef(false);

  const handleSystemLogout = useCallback(() => {
    clearCurrentLoginId();
    setUserLoginIdState("");
    setLoginSurfaceKey((k) => k + 1);
    props.setUserRole(null as unknown as UserRole);
    setUserName("");
    isAuthenticatedRef.current = false;
    currentViewRef.current = AppView.MOBILE_LOGIN;
    viewHistoryRef.current = [AppView.MOBILE_LOGIN];
    dispatch({ type: "TOGGLE_MENU", open: false });
    dispatch({ type: "TOGGLE_NOTICE", open: false });
  }, [props.setUserRole]);

  useEffect(() => {
    return registerUnifiedLogoutSystemHandler(handleSystemLogout);
  }, [handleSystemLogout]);

  // 부모 currentView와 동기화 (로그인 후 다음 페이지로 이동 등)
  useEffect(() => {
    if (state.currentView !== props.currentView) {
      dispatch({ type: "SET_VIEW", view: props.currentView });
    }
  }, [props.currentView]);

  /** 오프라인 캐시·모킹·경매 입찰 등 — 화면(서브메뉴)마다 저장 키가 겹치지 않게 라벨 동기화 */
  const listPageStorageLabel = useMemo(() => {
    const cv = props.currentView;
    if (cv === AppView.MOBILE_JOB_POSTING) return state.subPageTitle || "구인";
    if (cv === AppView.MOBILE_JOB_HISTORY) return "이용 내역";
    if (cv === AppView.MOBILE_NOTICE) return "공지사항";
    if (cv === AppView.MOBILE_SETTINGS) return "설정";
    if (cv === AppView.MOBILE_EDIT_PROFILE) return "상세 페이지";
    const standalone: Partial<Record<AppView, string>> = {
      [AppView.MOBILE_DASHBOARD]: "홈",
      [AppView.MOBILE_MY_INFO]: "내정보",
      [AppView.MOBILE_PAYMENT]: "결재",
      [AppView.MOBILE_COMMUNITY]: "커뮤니티",
      [AppView.MOBILE_TRADE_CHAT]: OPERATOR_CHAT_PAGE_TITLE,
      [AppView.MOBILE_MATDAEMAT]: "맛대맛",
      [AppView.MOBILE_LOGIN]: "로그인",
      [AppView.MOBILE_ROLE_SELECT]: "회원유형",
      [AppView.MOBILE_SIGNUP]: "가입",
      [AppView.MOBILE_PERMISSION_SETUP]: "권한 안내",
      [AppView.MOBILE_SPLASH]: "스플래시",
      [AppView.ADMIN_DASHBOARD]: "관리자",
      [AppView.ADMIN_MONITOR]: "관제",
    };
    return standalone[cv] ?? "";
  }, [props.currentView, state.subPageTitle]);

  useEffect(() => {
    setListPagePersistenceLabel(listPageStorageLabel);
  }, [listPageStorageLabel]);

  useEffect(() => {
    const onEmployerLight = (e: Event) => {
      const detail = (e as CustomEvent<ComplexEmployerLightEventDetail>).detail;
      setComplexEmployerLightFab(!!detail?.active);
    };
    window.addEventListener(COMPLEX_EMPLOYER_LIGHT_EVENT, onEmployerLight);
    return () => {
      window.removeEventListener(COMPLEX_EMPLOYER_LIGHT_EVENT, onEmployerLight);
      setComplexEmployerLightFab(false);
    };
  }, []);

  useEffect(() => {
    if (!USE_MOCK_FLAG) return;
    const mockScopeViews: AppView[] = [
      AppView.MOBILE_JOB_POSTING,
      AppView.MOBILE_JOB_HISTORY,
      AppView.MOBILE_NOTICE,
      AppView.MOBILE_EDIT_PROFILE,
      AppView.MOBILE_SETTINGS,
    ];
    if (!mockScopeViews.includes(props.currentView)) {
      syncMockRepoPageScope("");
      return;
    }
    syncMockRepoPageScope(listPageStorageLabel);
  }, [listPageStorageLabel, props.currentView]);

  /** APK: 무한 애니·펄스 CPU 절감용 루트 클래스 */
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (safeCapacitorIsNativeAppShell()) {
      root.classList.add('ilkkun-native-shell');
      return () => root.classList.remove('ilkkun-native-shell');
    }
  }, []);

  useEffect(() => {
    let raf = 0;
    let vvTimer: number | null = null;
    let lastAppliedHeight: number | null = null;
    /** 지도 위에서 포인터/손가락이 잡혀 있으면 --vh·relayout 과 겹쳐 화면이 떨림 */
    const pointerOnMapHost = new Set<number>();
    let touchStartsOnMap = 0;

    const ptrDown = (e: PointerEvent) => {
      unlockErrandAiProposalAudioForGesture();
      const el = e.target as Element | null;
      if (el?.closest?.('.ilkkun-map-host')) pointerOnMapHost.add(e.pointerId);
    };
    const ptrUp = (e: PointerEvent) => {
      pointerOnMapHost.delete(e.pointerId);
    };

    const touchStart = (e: TouchEvent) => {
      unlockErrandAiProposalAudioForGesture();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const n = e.changedTouches.item(i);
        const el = n?.target as Element | null;
        if (el?.closest?.('.ilkkun-map-host')) touchStartsOnMap++;
      }
    };
    const touchEndOrCancel = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const n = e.changedTouches.item(i);
        const el = n?.target as Element | null;
        if (el?.closest?.('.ilkkun-map-host')) touchStartsOnMap = Math.max(0, touchStartsOnMap - 1);
      }
    };

    const setVh = (source: 'window' | 'vv') => {
      if (pointerOnMapHost.size > 0 || touchStartsOnMap > 0) return;
      /** AI 전면 상세 — --vh 미세 변동이 지도·하단 버튼 레이아웃을 흔듦 */
      const aiOverlay = document.getElementById('ilkkun-errand-ai-overlay');
      if (aiOverlay?.getAttribute('data-errand-ai-overlay') === 'active') return;

      const isSimulator = isSimulatorVhMode();
      const vv = window.visualViewport;
      if (source === 'vv' && vv && typeof vv.scale === 'number' && Math.abs(vv.scale - 1) > 0.02) {
        return;
      }

      const realMobileH = vv?.height ?? window.innerHeight;
      const height = isSimulator ? 844 : realMobileH;
      // 수 px 단위 연속 변화(지도 제스처·vv 노이즈)로 루트 높이가 바뀌면 지도가 떨림
      const threshold = source === 'vv' ? 32 : 28;
      if (lastAppliedHeight !== null && Math.abs(height - lastAppliedHeight) < threshold) {
        return;
      }
      lastAppliedHeight = height;
      const vh = height * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    };

    const scheduleWindow = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setVh('window'));
    };

    const scheduleVvDebounced = () => {
      if (vvTimer != null) window.clearTimeout(vvTimer);
      vvTimer = window.setTimeout(() => {
        vvTimer = null;
        setVh('vv');
      }, 220);
    };

    document.addEventListener('pointerdown', ptrDown, true);
    document.addEventListener('pointerup', ptrUp, true);
    document.addEventListener('pointercancel', ptrUp, true);
    document.addEventListener('touchstart', touchStart, { capture: true, passive: true });
    document.addEventListener('touchend', touchEndOrCancel, { capture: true, passive: true });
    document.addEventListener('touchcancel', touchEndOrCancel, { capture: true, passive: true });

    scheduleWindow();
    window.addEventListener('resize', scheduleWindow);
    window.addEventListener('orientationchange', scheduleWindow);

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleVvDebounced);

    return () => {
      document.removeEventListener('pointerdown', ptrDown, true);
      document.removeEventListener('pointerup', ptrUp, true);
      document.removeEventListener('pointercancel', ptrUp, true);
      document.removeEventListener('touchstart', touchStart, true);
      document.removeEventListener('touchend', touchEndOrCancel, true);
      document.removeEventListener('touchcancel', touchEndOrCancel, true);
      if (raf) cancelAnimationFrame(raf);
      if (vvTimer != null) window.clearTimeout(vvTimer);
      window.removeEventListener('resize', scheduleWindow);
      window.removeEventListener('orientationchange', scheduleWindow);
      vv?.removeEventListener('resize', scheduleVvDebounced);
    };
  }, []);

  const handleSetView = useCallback(
    (view: AppView) => {
      currentViewRef.current = view;
      dispatch({ type: "SET_VIEW", view });
      props.setCurrentView(view);
    },
    [props.setCurrentView],
  );

  const performLogout = useCallback(
    (message?: string) => {
      void performUnifiedLogout({
        authLogout: auth.logout,
        systemLogout: handleSystemLogout,
        setCurrentView: handleSetView,
        message,
      });
    },
    [auth.logout, handleSystemLogout, handleSetView],
  );

  useEffect(() => {
    const onStale = () => {
      void performUnifiedLogout({
        authLogout: auth.logout,
        systemLogout: handleSystemLogout,
        setCurrentView: handleSetView,
        message: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      });
    };
    const unsub = subscribeToEvent(EVENT_TOPICS.AUTH_SESSION_STALE, onStale);
    window.addEventListener('ilkkun-auth-session-stale', onStale);
    return () => {
      unsub();
      window.removeEventListener('ilkkun-auth-session-stale', onStale);
    };
  }, [auth.logout, handleSystemLogout, handleSetView]);

  const handleGuinMatchNotificationOpen = useCallback(() => {
    try {
      sessionStorage.setItem('ilkkun_guin_pending_match_tab', '1');
    } catch {
      /* ignore */
    }
    dispatch({ type: 'SET_SUBPAGE', title: '구인', view: AppView.MOBILE_JOB_POSTING });
    handleSetView(AppView.MOBILE_JOB_POSTING);
  }, [dispatch, handleSetView]);

  /** 푸시 탭·SW 메시지·콜드스타트 대상 화면 이동 */
  const handleChatNotificationOpen = useCallback(
    (detail: ChatNotificationOpenDetail) => {
      openChatViewFromNotification(detail, {
        setCurrentView: (view) => {
          dispatch({ type: "SET_VIEW", view });
          props.setCurrentView(view);
        },
        setSubPageTitle: (title) => {
          dispatch({ type: "SET_SUBPAGE", title, view: AppView.MOBILE_JOB_POSTING });
        },
        openAdminSupportChat: () => setTradeChatOpen({ openAdminSupport: true }),
        openNoticeView: () => {
          dispatch({ type: "SET_VIEW", view: AppView.MOBILE_NOTICE });
          props.setCurrentView(AppView.MOBILE_NOTICE);
        },
      });
    },
    [dispatch, props.setCurrentView],
  );

  useEffect(() => {
    const goFromQuery = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const openNotice = sp.get("openNotice") === "1";
        const openTradeChat = sp.get("openTradeChat") === "1";
        const openGuinMatch = sp.get("openGuinMatch") === "1";
        const roomKey = sp.get("openTradeChatRoomKey") || "";
        const channel = sp.get("openTradeChatChannel") || "";
        if (!openNotice && !openTradeChat && !openGuinMatch) return;
        sp.delete("openNotice");
        sp.delete("openTradeChat");
        sp.delete("openGuinMatch");
        sp.delete("openTradeChatRoomKey");
        sp.delete("openTradeChatChannel");
        const qs = sp.toString();
        const path = window.location.pathname;
        window.history.replaceState({}, "", `${path}${qs ? `?${qs}` : ""}${window.location.hash}`);
        if (openGuinMatch) {
          handleGuinMatchNotificationOpen();
        } else if (openNotice) {
          handleChatNotificationOpen({ view: "notice" });
        } else {
          handleChatNotificationOpen({
            view: "tradeChat",
            roomKey: roomKey || undefined,
            channel: channel || undefined,
          });
        }
      } catch {
        /* ignore */
      }
    };
    goFromQuery();
    const onVis = () => {
      if (document.visibilityState === "visible") goFromQuery();
    };
    document.addEventListener("visibilitychange", onVis);
    const onSw = (e: MessageEvent) => {
      if (e.data?.type !== "ILKKUN_OPEN_VIEW") return;
      if (e.data?.view === "guinMatch") {
        handleGuinMatchNotificationOpen();
        return;
      }
      handleChatNotificationOpen({
        view: e.data?.view === "notice" ? "notice" : "tradeChat",
        roomKey: e.data?.roomKey,
        channel: e.data?.channel,
      });
    };
    navigator.serviceWorker?.addEventListener?.("message", onSw as EventListener);
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ChatNotificationOpenDetail>).detail || {};
      handleChatNotificationOpen(detail);
    };
    window.addEventListener("ilkkun-open-view", onCustom as EventListener);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      navigator.serviceWorker?.removeEventListener?.("message", onSw as EventListener);
      window.removeEventListener("ilkkun-open-view", onCustom as EventListener);
    };
  }, [handleChatNotificationOpen, handleGuinMatchNotificationOpen]);

  // 화면 전환은 부모 currentView 기준 (로그인 후 이동 등 정상 동작)
  const currentView = props.currentView;

  const activePageTitle =
    currentView === AppView.MOBILE_JOB_POSTING
      ? state.subPageTitle || '구인'
      : currentView === AppView.MOBILE_JOB_HISTORY
        ? '이용 내역'
        : currentView === AppView.MOBILE_TRADE_CHAT
          ? OPERATOR_CHAT_PAGE_TITLE
          : undefined;

  useMatchRealtime(auth?.user?.id, activePageTitle, userName);

  const realtimeViewer = useMemo(
    () => ({ authUserId: auth?.user?.id, userName }),
    [auth?.user?.id, userName],
  );

  const tradeProgressActive = useSyncExternalStore(
    subscribeMemberTradeProgressInvalidate,
    () => hasActiveMemberTradeProgress(realtimeViewer),
    () => false,
  );

  /**
   * 장식 애니메이션 정지 게이트 — **AI 자동배차 ON 은 여기서 제외**한다.
   * 배차 대기는 서버·GPS 쪽 일이라 화면 장식을 돌릴 이유가 없고, 그 동안 전역 애니메이션이
   * 계속 합성되면서 기기 발열이 커졌다. 진행 중 거래(카운트다운 등)만 idle 해제 대상이다.
   */
  const contentRealtimeDemand = Boolean(auth?.user?.id) && tradeProgressActive;

  useEffect(() => {
    syncAppIdleDocumentState(!contentRealtimeDemand);
    return () => clearAppIdleDocumentState();
  }, [contentRealtimeDemand]);

  const isAuthenticated = Boolean(auth?.isAuthenticated && auth?.user?.id);
  useEffect(() => {
    if (!isAuthenticated) {
      currentViewRef.current = resolveLoggedOutView(currentView);
      return;
    }
    currentViewRef.current = currentView;
  }, [currentView, isAuthenticated]);

  /** 홈 배너 — 최초 진입 후 셸 유지(언마운트 시 캐러셀이 첫 장만 고착되는 회귀 방지) */
  const [homeShellMounted, setHomeShellMounted] = useState(
    () => props.currentView === AppView.MOBILE_DASHBOARD,
  );
  const onHome = isAuthenticated && currentView === AppView.MOBILE_DASHBOARD;
  /** 비로그인 동안 회원 화면(Guest 헤더 포함)을 그리지 않음 — currentView 한 프레임 지연 대비 */
  const renderView = isAuthenticated ? currentView : resolveLoggedOutView(currentView);

  useEffect(() => {
    if (!isAuthenticated) {
      setHomeShellMounted(false);
      return;
    }
    if (currentView === AppView.MOBILE_DASHBOARD) {
      setHomeShellMounted(true);
      return;
    }
    if (
      currentView === AppView.MOBILE_LOGIN ||
      currentView === AppView.MOBILE_SPLASH ||
      currentView === AppView.MOBILE_ROLE_SELECT ||
      currentView === AppView.MOBILE_SIGNUP
    ) {
      setHomeShellMounted(false);
    }
  }, [currentView, isAuthenticated]);

  useEffect(() => {
    logBannerDebug(
      'MobileApp.layout',
      onHome
        ? '홈 뷰 활성 — MobileDashboard 표시·광고 슬라이드 ON'
        : homeShellMounted
          ? '홈 셸 keep-alive(숨김) — 광고 타이머 OFF'
          : '홈 미마운트',
      {
        currentView,
        onHome,
        homeShellMounted,
      },
    );
  }, [currentView, onHome, homeShellMounted]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) return;
    dispatch({ type: "TOGGLE_MENU", open: false });
    dispatch({ type: "TOGGLE_NOTICE", open: false });
    const next = resolveLoggedOutView(currentView);
    viewHistoryRef.current = [next];
    if (currentView !== next) {
      handleSetView(next);
    }
  }, [isAuthenticated, currentView, handleSetView]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const stack = viewHistoryRef.current;
    if (stack.length === 0) {
      stack.push(currentView);
      return;
    }
    if (stack[stack.length - 1] !== currentView) {
      stack.push(currentView);
      if (stack.length > 60) stack.splice(0, stack.length - 60);
    }
  }, [currentView, isAuthenticated]);

  useEffect(() => {
    const u = auth?.user;
    if (!u) return;
    props.setUserRole(u.role);
    const headerLabel =
      u.role === UserRole.EMPLOYER && String(u.tradeName || '').trim()
        ? String(u.tradeName).trim()
        : u.name;
    setUserName(sanitizeDisplayLoginName(normalizeDisplayName(headerLabel)));
    if (
      (currentView === AppView.MOBILE_LOGIN || currentView === AppView.MOBILE_SPLASH) &&
      readStoredAuthUser()
    ) {
      handleSetView(resolvePostLoginView());
    }
  }, [auth?.user, currentView, handleSetView, props.setUserRole]);

  /** APK 최초 1회 — OS 권한 순차 안내 */
  useEffect(() => {
    if (!auth?.user?.id) return;
    scheduleNativePermissionSetupAlerts(700);
  }, [auth?.user?.id]);

  /** 로그인 세션 — FCM 토큰 서버 등록(조용히). 설치/로그인 중 진단 팝업 금지 */
  useEffect(() => {
    if (!auth?.user?.id) return;
    const t = window.setTimeout(() => {
      void import('../services/notification/fcmRegistration')
        .then((m) => m.ensureFcmTokenRegistered({ toast: false, reason: 'app_session' }))
        .catch(() => {});
    }, 2_400);
    return () => window.clearTimeout(t);
  }, [auth?.user?.id]);

  /** Android 하드웨어 뒤로가기: 모달·채팅방 등은 각 화면에서 이벤트를 소비하고, 최상위(대시보드 등)에서는 종료 확인 */
  useEffect(() => {
    let sub: { remove: () => Promise<void> } | undefined;
    let cancelled = false;

    void (async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform() || cancelled) return;
        const { App } = await import('@capacitor/app');
        sub = await App.addListener('backButton', () => {
          const nowView = currentViewRef.current;
          const nowAuthed = isAuthenticatedRef.current;
          if (isAppConfirmDialogOpen()) {
            resolveAppConfirm(false);
            return;
          }

          const askExit = () => {
            showAppConfirm('정말로 종료 하시겠습니까?', {
              onYes: () => {
                void App.exitApp();
              },
            });
          };

          /** 로그아웃 후 뒤로가기 — Guest 회원 화면 복원 금지. 로그인에서는 종료 확인 */
          if (!nowAuthed) {
            if (resolveLoggedOutHardwareBack(nowView) === 'exit') {
              askExit();
              return;
            }
            viewHistoryRef.current = [AppView.MOBILE_LOGIN];
            handleSetView(AppView.MOBILE_LOGIN);
            return;
          }

          /** 홈에서는 자식 화면 이벤트보다 종료 팝업을 우선 보장 (팝업 미노출·화면 떨림 방지) */
          if (nowView === AppView.MOBILE_DASHBOARD) {
            askExit();
            return;
          }

          const ev = new CustomEvent('ilkkun-android-back', { cancelable: true });
          window.dispatchEvent(ev);
          if (ev.defaultPrevented) return;

          /** 로그인 이후에는 로그인/스플래시로 역이동하지 않음(빈 화면·깜빡임 방지) */
          const blockedWhenAuthed = new Set<AppView>([
            AppView.MOBILE_SPLASH,
            AppView.MOBILE_LOGIN,
            AppView.MOBILE_ROLE_SELECT,
            AppView.MOBILE_SIGNUP,
          ]);

          const stack = viewHistoryRef.current;
          if (stack.length > 1) {
            stack.pop(); // current
            while (stack.length > 0) {
              const prev = stack[stack.length - 1];
              if (!prev) break;
              if (blockedWhenAuthed.has(prev)) {
                stack.pop();
                continue;
              }
              handleSetView(prev);
              return;
            }
          }

          askExit();
        });
      } catch {
        /* 웹 빌드·플러그인 미설치 시 무시 */
      }
    })();

    return () => {
      cancelled = true;
      void sub?.remove();
    };
  }, [handleSetView]);

  useEffect(() => {
    const onOpenTradeChat = (evt: Event) => {
      const detail = (evt as CustomEvent<{ openAdminSupport?: boolean; adminSupportKind?: 'general' | 'adInquiry' }>).detail;
      setTradeChatOpen({
        openAdminSupport: detail?.openAdminSupport !== false,
        adminSupportKind: detail?.adminSupportKind === 'adInquiry' ? 'adInquiry' : 'general',
      });
      handleSetView(AppView.MOBILE_TRADE_CHAT);
    };
    window.addEventListener('ilkkun-open-trade-chat', onOpenTradeChat as EventListener);
    return () => window.removeEventListener('ilkkun-open-trade-chat', onOpenTradeChat as EventListener);
  }, [handleSetView]);

  useEffect(() => {
    const onOpenGuinMatch = () => handleGuinMatchNotificationOpen();
    window.addEventListener('ilkkun-open-guin-match', onOpenGuinMatch);
    return () => window.removeEventListener('ilkkun-open-guin-match', onOpenGuinMatch);
  }, [handleGuinMatchNotificationOpen]);

  const handleMenuClick = (title: string) => {
    if (isLegacyIntegratedMatchHistoryRoute(title)) {
      showAppAlert('매칭 내역은 각 메뉴의 「매칭」 탭에서 확인해 주세요.');
      dispatch({ type: "SET_VIEW", view: AppView.MOBILE_DASHBOARD });
      props.setCurrentView(AppView.MOBILE_DASHBOARD);
      return;
    }
    if (title === '커뮤니티') {
      dispatch({ type: "SET_VIEW", view: AppView.MOBILE_COMMUNITY });
      props.setCurrentView(AppView.MOBILE_COMMUNITY);
      return;
    }
    if (isOperatorChatHomeMenuLabel(title)) {
      if (!auth.isAuthenticated) {
        showAppAlert('로그인 후 이용해 주세요.');
        return;
      }
      dispatch({ type: "SET_VIEW", view: AppView.MOBILE_TRADE_CHAT });
      props.setCurrentView(AppView.MOBILE_TRADE_CHAT);
      return;
    }
    if (title === '맛대맛') {
      if (!auth.isAuthenticated) {
        showAppAlert('로그인 후 이용해 주세요.');
        return;
      }
      if (!isMatdaematPromoSuppressed()) {
        setMatdaematPromoOpen(true);
      }
      dispatch({ type: "SET_VIEW", view: AppView.MOBILE_MATDAEMAT });
      props.setCurrentView(AppView.MOBILE_MATDAEMAT);
      return;
    }
    if (isErrandCategoryRow({ category: title })) {
      if (!auth.isAuthenticated) {
        showAppAlert('로그인 후 이용해 주세요.');
        return;
      }
    }
    dispatch({ type: "SET_SUBPAGE", title, view: AppView.MOBILE_JOB_POSTING });
    props.setCurrentView(AppView.MOBILE_JOB_POSTING);
  };

  const handleErrandOpenProgress = useCallback(() => {
    dispatchErrandTabSwitch('match');
    dispatch({ type: 'SET_SUBPAGE', title: '심부름', view: AppView.MOBILE_JOB_POSTING });
    props.setCurrentView(AppView.MOBILE_JOB_POSTING);
  }, [props.setCurrentView]);

  /** APK·실기기 모바일 웹: 부모 flex(100dvh) — web --vh 이중 계산으로 카드 하단이 잘리지 않게 */
  const isNativeShell = safeCapacitorIsNativeAppShell();
  const rootShellStyle: CSSProperties =
    isNativeShell || isRealMobileShell() || renderView === AppView.MOBILE_LOGIN
      ? { height: '100%', minHeight: 0, flex: '1 1 0%' }
      : { height: 'calc(var(--vh, 1vh) * 100)' };

  return (
    <SoundProvider>
      <AppRealtimeDemandProvider authUserId={auth?.user?.id} userName={userName}>
      <div
        className={`flex min-h-0 w-full flex-1 flex-col overflow-hidden ${renderView === AppView.MOBILE_ROLE_SELECT ? '' : 'font-sans'} select-none relative ${
          renderView === AppView.MOBILE_LOGIN
            ? 'bg-transparent text-white'
            : renderView === AppView.MOBILE_MATDAEMAT
              ? 'bg-[#121212] text-white'
              : 'bg-black text-white'
        }`}
        style={rootShellStyle}
      >
        {renderView === AppView.MOBILE_LOGIN && (
          <LoginView
            key={loginSurfaceKey}
            setCurrentView={handleSetView}
            setUserRole={props.setUserRole}
            setUserName={(name) => setUserName(sanitizeDisplayLoginName(normalizeDisplayName(name)))}
            setUserLoginId={setUserLoginId}
            onAdminLogin={props.onAdminLogin}
          />
        )}

        {renderView === AppView.MOBILE_ROLE_SELECT && (
          <RoleSelectView setCurrentView={handleSetView} setUserRole={props.setUserRole} />
        )}

        {renderView === AppView.MOBILE_SIGNUP && (
          <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
            <SignUpView
              setCurrentView={handleSetView}
              userRole={props.userRole}
              onUserSignup={props.onUserSignup}
            />
          </div>
        )}

        {homeShellMounted && isAuthenticated && (
          <div
            className={
              onHome
                ? 'flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden'
                : 'hidden'
            }
            aria-hidden={!onHome}
          >
            <MobileDashboard
              currentView={currentView}
              userName={userName}
              setCurrentView={handleSetView}
              userRole={props.userRole}
              onMenuClick={handleMenuClick}
              homeMenuCounts={homeMenuCounts}
              showNotice={state.showNotice}
              showMenu={state.showMenu}
              toggleNotice={(open) => dispatch({ type: "TOGGLE_NOTICE", open })}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              onSystemLogout={() => performLogout()}
              adsActive={onHome}
            />
          </div>
        )}

        {/* 내 정보 페이지 */}
        {renderView === AppView.MOBILE_MY_INFO && (
          <Suspense fallback={<ViewRouteFallback />}>
            <MyInfoView
              setCurrentView={handleSetView}
              userRole={props.userRole}
              userName={userName}
              userLoginId={userLoginId}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              onUnifiedLogout={(message) => performLogout(message)}
            />
          </Suspense>
        )}

        {/* 결재 관리 페이지 (전용 뷰 사용) */}
        {renderView === AppView.MOBILE_PAYMENT && (
          <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
            <Suspense fallback={<ViewRouteFallback />}>
              <PaymentView
                setCurrentView={handleSetView}
                userRole={props.userRole}
                userName={userName}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              />
            </Suspense>
          </div>
        )}

        {/* 관리자 대시보드 (leemaster4879 / admin 로그인 시) */}
        {renderView === AppView.ADMIN_DASHBOARD && (
          <div className="flex h-full w-full flex-col items-center overflow-y-auto bg-[#050B14] p-6 text-white">
            <div className="mb-2 text-lg font-bold text-cyan-400">관리자 대시보드</div>
            <div className="mb-4 text-sm text-slate-400">{userName}으로 로그인되었습니다.</div>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem('ilkkun_monitor_back', AppView.ADMIN_DASHBOARD);
                } catch {
                  /* ignore */
                }
                handleSetView(AppView.ADMIN_MONITOR);
              }}
              className="mb-4 w-full max-w-sm rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-left text-sm font-bold text-cyan-200 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/15"
            >
              실시간 관제 (네이버 지도)
            </button>
            <AdminDepositSettingsPanel />
            <button
              type="button"
              onClick={() => performLogout()}
              className="mt-6 px-6 py-3 rounded-xl border border-slate-600 bg-slate-800 text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-400"
            >
              로그아웃 (모바일 로그인으로)
            </button>
          </div>
        )}

        {renderView === AppView.ADMIN_MONITOR && (
          <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
            <Suspense fallback={<ViewRouteFallback />}>
              <RealtimeMonitorView setCurrentView={handleSetView} />
            </Suspense>
          </div>
        )}

        {renderView === AppView.MOBILE_COMMUNITY && (
          <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
            <Suspense fallback={<ViewRouteFallback tone="light" />}>
              <CommunityPageMain
              setCurrentView={handleSetView}
              onMenuClick={handleMenuClick}
              userName={userName}
              userLoginId={userLoginId}
              userRole={props.userRole}
              showMenu={state.showMenu}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
            </Suspense>
          </div>
        )}

        {renderView === AppView.MOBILE_TRADE_CHAT && (
          <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
            <Suspense fallback={<ViewRouteFallback />}>
              <TradeChatView
                setCurrentView={handleSetView}
                userName={userName}
                userRole={props.userRole}
                showMenu={state.showMenu}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
                openPayload={tradeChatOpen}
                onConsumedOpenPayload={consumeTradeChatOpen}
                tradeUnreadTotal={tradeUnreadTotal}
              />
            </Suspense>
          </div>
        )}

        {renderView === AppView.MOBILE_MATDAEMAT && (
          <div className="flex h-full min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-x-hidden overflow-y-hidden bg-[#121212]">
            <Suspense fallback={<ViewRouteFallback />}>
              <MatdaematPageMain
                setCurrentView={handleSetView}
                promoAdOpen={matdaematPromoOpen}
                onPromoAdOpen={() => {
                  if (!isMatdaematPromoSuppressed()) setMatdaematPromoOpen(true);
                }}
                onPromoAdClose={() => setMatdaematPromoOpen(false)}
              />
            </Suspense>
          </div>
        )}

        {[
          AppView.MOBILE_JOB_POSTING,
          AppView.MOBILE_JOB_HISTORY,
          AppView.MOBILE_NOTICE,
          AppView.MOBILE_EDIT_PROFILE,
          AppView.MOBILE_SETTINGS,
        ].includes(renderView) && (() => {
          const title = renderView === AppView.MOBILE_JOB_POSTING
            ? state.subPageTitle || "구인"
            : renderView === AppView.MOBILE_JOB_HISTORY
            ? "이용 내역"
            : renderView === AppView.MOBILE_NOTICE
            ? "공지사항"
            : renderView === AppView.MOBILE_SETTINGS
            ? "설정"
            : "상세 페이지";
          const isErrand = isErrandCategoryRow({ category: title });
          const isStoreTransfer =
            title === '부동산' ||
            title === '매장 양도양수' ||
            title === '점포임대' ||
            title === '상점임대' ||
            title === '상가임대';
                    const isAuction = isClosureAuctionSubPageTitle(title);
          const isSettings = title === '설정';
          const isNotice = title === '공지' || title === '공지사항';
          const isHistory = title === '내역' || title === '이용 내역';
          return (
          <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
          <Suspense fallback={<ViewRouteFallback />}>
            {title === '구인' ? (
              <GuinPageMain
                userName={userName}
                userRole={props.userRole}
                authUserId={auth?.user?.id}
                onMenuClick={handleMenuClick}
                setCurrentView={handleSetView}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              />
            ) : title === '구직' ? (
              <GujikPageMain
                userName={userName}
                userRole={props.userRole}
                authUserId={auth?.user?.id}
                onMenuClick={handleMenuClick}
                setCurrentView={handleSetView}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              />
            ) : title === '일당' ? (
              <DailyPageMain
                userName={userName}
                userRole={props.userRole}
                authUserId={auth?.user?.id}
                onMenuClick={handleMenuClick}
                setCurrentView={handleSetView}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              />
            ) : title === '아르바이트' ? (
              <AlbaPageMain
                userName={userName}
                userRole={props.userRole}
                authUserId={auth?.user?.id}
                onMenuClick={handleMenuClick}
                setCurrentView={handleSetView}
                toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
              />
          ) : isStoreTransfer ? (
            <StorePageMain
              key={title}
              title={title}
              userName={userName}
              userRole={props.userRole}
              authUserId={auth?.user?.id}
              onMenuClick={handleMenuClick}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : isAuction ? (
            <AuctionPageMain
              key={title}
              title={title}
              userName={userName}
              userRole={props.userRole}
              authUserId={auth?.user?.id}
              onMenuClick={handleMenuClick}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : isErrand ? (
            <ErrandPageMain
              key="errand"
              title={title}
              userName={userName}
              userRole={props.userRole}
              authUserId={auth?.user?.id}
              onMenuClick={handleMenuClick}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : isSettings ? (
            <SubPageViewSettings
              key={title}
              title={title}
              userName={userName}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : isNotice ? (
            <SubPageViewNotice
              key={title}
              title={title}
              userName={userName}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : isHistory ? (
            <SubPageViewHistory
              key={title}
              title={title}
              userName={userName}
              userRole={props.userRole}
              setCurrentView={handleSetView}
              toggleMenu={(open) => dispatch({ type: "TOGGLE_MENU", open })}
            />
          ) : (
            /**
             * [레거시 SubPageView 은퇴] 표준 메뉴(구인·구직·일당·아르바이트·상점·경매·커뮤니티·매칭내역·설정·공지·내역)는
             * 모두 전용 페이지로 분리됨. 분류되지 않은 title 은 모놀리식 폴백 대신 가벼운 안내 화면을 표시한다.
             */
            <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-slate-300">
              <p className="text-base font-bold text-slate-100">{title}</p>
              <p className="text-sm text-slate-400">준비 중인 페이지입니다.</p>
              <button
                type="button"
                onClick={() => handleSetView(AppView.MOBILE_DASHBOARD)}
                className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-5 py-2.5 text-sm font-bold text-cyan-200 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/15"
              >
                홈으로
              </button>
            </div>
          )}
          </Suspense>
          </div>
          );
        })()}

        {renderView === AppView.MOBILE_SPLASH && (
          <div className="w-full h-full flex flex-col items-center justify-center bg-black animate-[fadeIn_0.5s_ease-out]">
            <IlkkunRocketSplashLogo />
          </div>
        )}

        <ToastHost />
        <AppAlertHost />
        <FeePaymentPromptHost />
        <ErrandAiDispatchHostGate
          isAuthenticated={isAuthenticated}
          userName={userName}
          authUserId={auth?.user?.id}
          userRole={props.userRole}
          onOpenProgress={handleErrandOpenProgress}
        />
        {matdaematPromoOpen && renderView === AppView.MOBILE_MATDAEMAT ? (
          <Suspense fallback={null}>
            <MatdaematPromoAdModal
              open
              onClose={() => setMatdaematPromoOpen(false)}
            />
          </Suspense>
        ) : null}
        <MobileSiteInboxFab
          activeView={currentView}
          storageScopeKey={listPageStorageLabel}
          unreadCount={tradeUnreadTotal}
          fabTone={
            currentView === AppView.MOBILE_COMMUNITY || complexEmployerLightFab
              ? 'light'
              : 'default'
          }
          hideFab={
            currentView === AppView.MOBILE_TRADE_CHAT ||
            currentView === AppView.MOBILE_MATDAEMAT ||
            currentView === AppView.MOBILE_SPLASH ||
            currentView === AppView.MOBILE_LOGIN ||
            currentView === AppView.MOBILE_ROLE_SELECT ||
            currentView === AppView.MOBILE_SIGNUP ||
            !auth.isAuthenticated ||
            !auth.user?.id
          }
          onMemberOpenAdminChat={() => {
            if (!auth.user?.id) return;
            setTradeChatOpen({ openAdminSupport: true, adminSupportKind: 'general' });
            handleSetView(AppView.MOBILE_TRADE_CHAT);
          }}
        />
      </div>
      <SideMenu isOpen={state.showMenu} onClose={() => dispatch({ type: "TOGGLE_MENU", open: false })} setCurrentView={handleSetView} onSystemLogout={() => performLogout()} />
      </AppRealtimeDemandProvider>
    </SoundProvider>
  );
};

export default MobileApp;
