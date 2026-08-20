/**
 * 전역 「운영채팅」 화면 — 운영관리자 1:1 상담 전용 (`/api/v2/messages`).
 * 메뉴별 매칭 1:1은 각 `*ChatTab` / `*ChatShell` — trade-chat API, 이 화면과 분리.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { IlkkunRocketTopBarLogo } from '@ilkkun/rocket-brand';
import ChatWindow from '../../common/chat/ChatWindow';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import { AppView, UserRole } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { showAppAlert, showAppConfirm } from '../../../services/ui/appAlertStore';
import { getMobileChatPollMs, getMobileChatPollSseFallbackMs } from '../../../constants/mobileTiming';
import { RealtimeClient } from '../../../services/realtime';
import {
  shouldAllowPeriodicHttpPoll,
  subscribeEventDrivenGate,
} from '../../../services/realtime/eventDrivenPollPolicy';
import {
  adminSupportTradeRoomKey,
  deleteTradeRoomCompletely,
  replaceTradeMessages,
  ensureAdminSupportTradeRoom,
  isAdminSupportTradeRoomMeta,
  getUnreadCountForRoom,
  listAdminSupportTradeRoomsForUser,
  loadTradeMessagesForUser,
  loadTradeRoomMeta,
  markTradeRoomRead,
  unmarkUserLeftTradeRoom,
  resolveMySenderIdForRoom,
  saveTradeRoomMeta,
  type TradeRoomMeta,
  type TradeChatMessage,
} from '../../../services/menuIsolation/aggregateMenuTradeChat';
import PageUnderNoticeAdStrip from '../common/PageUnderNoticeAdStrip';
import MobileAppTopBar from '../common/MobileAppTopBar';
import TradeChatSingleTitleBar from './TradeChatSingleTitleBar';
import { MessagesSquare } from 'lucide-react';
import { useChatComposerChrome } from '../../../hooks/useChatComposerChrome';
import { resolveMemberRepImageUrl, resolveEffectiveLoginId } from '../../../services/auth/sessionProfile';
import {
  MATCH_CHAT_WINDOW_SHELL_CLASS,
} from '../constants/matchChatTheme';
import {
  clearStoredOwner,
  ensureMessagesV2Room,
  fetchMessagesV2Room,
  leaveMessagesV2Room,
  loadStoredOwner,
  postOwnerMessage,
  postOwnerTyping,
} from '../../../services/api/messagesV2Api';
import {
  mapV2MessagesToTrade,
  syncMemberAdminConsultFromV2,
  syncMemberAdInquiryConsultFromV2,
  resolveMemberV2OwnerId,
  AD_INQUIRY_OWNER_CTX_KEY,
} from '../../../services/api/messagesV2MemberSync';
import { subscribeToEvent, emitEvent, EVENT_TOPICS, OPERATOR_CHAT_PAGE_TITLE } from '@ilkkun/api';
import {
  INCOMING_MESSAGE_BODY,
  notifyMemberIncomingMessage,
  pushService,
} from '../../../services/notification/pushService';
import { setActiveViewingTradeRoomKey } from '../../../services/chat/activeTradeChatRoom';

import {
  MOBILE_CHAT_PAGE_AMBIENT,
  PREMIUM_CHAT_AVATAR_SHELL,
  PREMIUM_CHAT_CATEGORY_CHIP,
  TRADE_CHAT_PAGE_CONTENT_SHELL,
  TRADE_CHAT_ROOM_CARD,
  TRADE_CHAT_SEARCH_INPUT,
  TRADE_CHAT_PAGE_BG,
  TRADE_CHAT_ROOM_HEADER_BG,
  TRADE_CHAT_TOPBAR_HEADER,
  TRADE_CHAT_TOPBAR_LOGO_FOCUS,
  TRADE_CHAT_TOPBAR_MENU_BTN,
  TRADE_CHAT_TOPBAR_SHELL,
  TRADE_CHAT_TOPBAR_USER,
} from '../common/kakaoChatRoomListUi';
/** 채팅방 헤더 — 프리미엄 다크 톤 (전역 채팅 전용) */
const CHAT_ROOM_HEADER_BG = TRADE_CHAT_ROOM_HEADER_BG;

export type TradeChatOpenPayload = {
  /** @deprecated 매칭 채팅은 메뉴 *ChatTab 으로 이동 — 무시됨 */
  item?: unknown;
  listPageTitle?: string;
  forcedRoomBuyerUserId?: string;
  forcedBuyerDisplayName?: string;
  /** 회원: 운영관리자 1:1 상담 방 열기 */
  openAdminSupport?: boolean;
  adminSupportKind?: 'general' | 'adInquiry';
};

interface TradeChatViewProps {
  setCurrentView: (view: AppView) => void;
  userName: string;
  userRole?: UserRole | null;
  showMenu?: boolean;
  toggleMenu?: (open: boolean) => void;
  openPayload: TradeChatOpenPayload | null;
  onConsumedOpenPayload: () => void;
  /** 운영관리자 상담(messages_v2) 미읽음 — 메뉴 매칭 채팅과 분리 */
  tradeUnreadTotal?: number;
}

const TradeChatView: React.FC<TradeChatViewProps> = ({
  setCurrentView,
  userName,
  userRole = null,
  showMenu = false,
  toggleMenu,
  openPayload,
  onConsumedOpenPayload,
  tradeUnreadTotal = 0,
}) => {
  const auth = useAuth();
  const userId = auth.user?.id || '';
  const viewerLoginId = useMemo(() => resolveEffectiveLoginId(userId), [userId]);
  const displayLoginName = useMemo(() => {
    const cleaned = String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || '회원';
  }, [userName]);
  const chatUnreadBadge =
    tradeUnreadTotal > 0 ? (
      <span className="flex min-h-[22px] min-w-[22px] items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-600 px-2 text-xs font-black text-white shadow-[0_0_12px_rgba(244,63,94,0.45)] ring-2 ring-[#080b10]">
        {tradeUnreadTotal > 99 ? '99+' : tradeUnreadTotal}
      </span>
    ) : null;
  const resolveAdminSupportOwner = useCallback((useAdInquiryOwner: boolean): { ownerId: string; ownerName: string } => {
    const fallbackName = userName.trim() || '회원';
    if (!useAdInquiryOwner) {
      return { ownerId: resolveMemberV2OwnerId(userId), ownerName: fallbackName };
    }
    try {
      const raw = localStorage.getItem(AD_INQUIRY_OWNER_CTX_KEY);
      if (!raw) return { ownerId: userId, ownerName: fallbackName };
      const parsed = JSON.parse(raw) as { ownerId?: string; ownerName?: string } | null;
      const ctxOwnerId = String(parsed?.ownerId || '').trim();
      if (!ctxOwnerId.startsWith('adinq_')) return { ownerId: userId, ownerName: fallbackName };
      return {
        ownerId: ctxOwnerId,
        ownerName: String(parsed?.ownerName || '').trim() || fallbackName,
      };
    } catch {
      return { ownerId: userId, ownerName: fallbackName };
    }
  }, [userId, userName, viewerLoginId]);
  const [roomList, setRoomList] = useState<TradeRoomMeta[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRoomKey, setActiveRoomKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<TradeChatMessage[]>([]);
  const [composerDraft, setComposerDraft] = useState('');
  const [metaTick, setMetaTick] = useState(0);
  const [chatWindowKey, setChatWindowKey] = useState(0);
  /** 운영관리자 상담(V2) — 서버 상태 */
  const [v2ConsultOpen, setV2ConsultOpen] = useState(false);
  const [v2RoomLost, setV2RoomLost] = useState(false);
  const [v2TypingPeers, setV2TypingPeers] = useState<{ owner: boolean; admin: boolean }>({
    owner: false,
    admin: false,
  });
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveViewingTradeRoomKey(activeRoomKey);
    return () => setActiveViewingTradeRoomKey(null);
  }, [activeRoomKey]);

  const tradeRoomComposerChrome = useChatComposerChrome(!!activeRoomKey);
  const [adminSupportKind, setAdminSupportKind] = useState<'general' | 'adInquiry'>('general');
  const adminSupportOwner = useMemo(
    () => resolveAdminSupportOwner(adminSupportKind === 'adInquiry'),
    [resolveAdminSupportOwner, adminSupportKind],
  );
  const adminOwnerId = adminSupportOwner.ownerId;
  const adminOwnerName = adminSupportOwner.ownerName;

  const applyRoomList = useCallback(() => {
    if (!userId) {
      setRoomList([]);
      return;
    }
    const rooms = listAdminSupportTradeRoomsForUser(userId).filter(isAdminSupportTradeRoomMeta);
    for (const m of rooms) {
      const photo = resolveMemberRepImageUrl(viewerLoginId, userRole);
      if (photo && m.imageUrl !== photo) {
        saveTradeRoomMeta({ ...m, imageUrl: photo, updatedAt: new Date().toISOString() });
      }
    }
    setRoomList(listAdminSupportTradeRoomsForUser(userId).filter(isAdminSupportTradeRoomMeta));
  }, [userId, viewerLoginId, userRole]);

  const syncAdminConsultRooms = useCallback(async () => {
    if (!userId) return;
    try {
      await syncMemberAdminConsultFromV2(userId, { buyerDisplayName: displayLoginName });
      await syncMemberAdInquiryConsultFromV2(userId, { buyerDisplayName: displayLoginName });
    } catch {
      /* offline */
    }
  }, [userId, displayLoginName]);

  useEffect(() => {
    applyRoomList();
  }, [applyRoomList]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      await syncAdminConsultRooms();
      if (!cancelled) applyRoomList();
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, syncAdminConsultRooms, applyRoomList]);

  useEffect(() => {
    const bump = () => {
      applyRoomList();
    };
    const unsubUnread = subscribeToEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH, bump);
    const unsubChat = subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, bump);
    window.addEventListener('storage', bump);
    return () => {
      unsubUnread();
      unsubChat();
      window.removeEventListener('storage', bump);
    };
  }, [applyRoomList]);

  useEffect(() => {
    // APK + FCM 미설정 시 PushNotifications 호출이 강제 종료를 유발하므로 웹만 요청
    void import('../../../services/utils/capacitorSafe').then(({ safeCapacitorIsNativeAppShell }) => {
      if (safeCapacitorIsNativeAppShell()) return;
      void pushService.requestPermission().catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (!openPayload || !auth.user?.id) return;
    if (openPayload.openAdminSupport) {
      const kind = openPayload.adminSupportKind === 'adInquiry' ? 'adInquiry' : 'general';
      setAdminSupportKind(kind);
      const rk = adminSupportTradeRoomKey(auth.user.id, kind);
      void (async () => {
        try {
          const prevStored = loadStoredOwner('member', adminOwnerId);
          const v2Room = await ensureMessagesV2Room({
            ownerKind: 'member',
            ownerId: adminOwnerId,
            ownerName: adminOwnerName,
          });
          if (!prevStored || prevStored.roomId !== v2Room.roomId) {
            deleteTradeRoomCompletely(rk);
          }
          ensureAdminSupportTradeRoom({
            buyerUserId: auth.user.id,
            buyerDisplayName: userName,
            buyerMemberNo: auth.user?.memberNo,
            kind,
          });
          setV2ConsultOpen(true);
          setV2RoomLost(false);
          setChatWindowKey((x) => x + 1);
          setActiveRoomKey(rk);
          // 방을 여는 즉시 읽음 처리 → 카운트가 스크롤 감지 시점(나중)이 아니라 open 시점에 사라짐
          // (목록 클릭 경로와 동일하게 맞춤)
          markTradeRoomRead(rk, auth.user.id);
          emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
        } catch (e) {
          console.error(e);
          showAppAlert(e instanceof Error ? e.message : '채팅방을 열 수 없습니다.');
        }
      })();
      onConsumedOpenPayload();
      void applyRoomList();
      return;
    }
    if (openPayload.item) {
      onConsumedOpenPayload();
      showAppAlert('매칭·거래 채팅은 해당 메뉴의 「채팅」 탭에서 이용해 주세요.');
    }
  }, [openPayload, auth.user?.id, auth.user?.memberNo, userName, adminOwnerId, adminOwnerName, onConsumedOpenPayload, applyRoomList]);

  const activeMeta = useMemo(() => {
    void metaTick;
    return activeRoomKey ? loadTradeRoomMeta(activeRoomKey) : null;
  }, [activeRoomKey, metaTick]);

  const isAdminSupportRoom = useMemo(() => isAdminSupportTradeRoomMeta(activeMeta), [activeMeta]);
  const isAdInquirySupportRoom = useMemo(() => {
    if (!activeMeta) return false;
    const lid = String(activeMeta.listingId || '');
    if (lid === 'member-pc-admin-chat-adinq') return true;
    return String(activeMeta.roomKey || '').startsWith('pc-admin-member-adinq__');
  }, [activeMeta]);

  useEffect(() => {
    if (!isAdminSupportRoom) return;
    setAdminSupportKind(isAdInquirySupportRoom ? 'adInquiry' : 'general');
  }, [isAdminSupportRoom, isAdInquirySupportRoom]);

  useEffect(() => {
    if (!activeRoomKey) return;
    const meta = loadTradeRoomMeta(activeRoomKey);
    if (!isAdminSupportTradeRoomMeta(meta)) {
      setActiveRoomKey(null);
    }
  }, [activeRoomKey]);

  useEffect(() => {
    if (!activeRoomKey || !userId) return;
    if (!isAdminSupportTradeRoomMeta(loadTradeRoomMeta(activeRoomKey))) return;
    let cancelled = false;
    const roomKey = activeRoomKey;
    const syncFromV2 = async () => {
      try {
        const meta = loadTradeRoomMeta(roomKey);
        const isAd =
          String(meta?.listingId || '') === 'member-pc-admin-chat-adinq' ||
          String(meta?.roomKey || '').startsWith('pc-admin-member-adinq__');
        const result = isAd
          ? await syncMemberAdInquiryConsultFromV2(userId, { buyerDisplayName: userName })
          : await syncMemberAdminConsultFromV2(userId, { buyerDisplayName: userName });
        if (cancelled) return;
        if (result.status === 'lost') {
          setV2ConsultOpen(false);
          setV2RoomLost(true);
          return;
        }
        setMessages(result.messages);
        setV2ConsultOpen(result.status === 'open');
        setV2RoomLost(false);
        setV2TypingPeers(result.typing ?? { owner: false, admin: false });
        if (result.status !== 'open' && typingTimeoutRef.current != null) {
          window.clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = null;
        }
        setMetaTick((t) => t + 1);
      } catch (e) {
        console.warn('[TradeChatView] messages v2 sync', e);
      }
    };
    void syncFromV2();
    const onSse = (e: Event) => {
      const d = (e as CustomEvent<{ roomKey?: string }>).detail;
      if (d?.roomKey && d.roomKey !== roomKey) return;
      void syncFromV2();
    };
    window.addEventListener('ilkkun_messages_v2_sse', onSse as EventListener);
    let pollTimer: number | null = null;
    const armPoll = () => {
      if (document.visibilityState !== 'visible' || !shouldAllowPeriodicHttpPoll('trade-chat-view')) {
        if (pollTimer != null) {
          window.clearTimeout(pollTimer);
          pollTimer = null;
        }
        return;
      }
      if (pollTimer != null) return;
      const pollMs = () =>
        RealtimeClient.instance.isSseConnected
          ? getMobileChatPollSseFallbackMs()
          : getMobileChatPollMs();
      const next = () => {
        pollTimer = window.setTimeout(async () => {
          if (
            !cancelled &&
            document.visibilityState === 'visible' &&
            shouldAllowPeriodicHttpPoll('trade-chat-view')
          ) {
            await syncFromV2();
            next();
          } else {
            pollTimer = null;
          }
        }, pollMs());
      };
      next();
    };
    armPoll();
    document.addEventListener('visibilitychange', armPoll);
    const unsubGate = subscribeEventDrivenGate(() => armPoll());
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', armPoll);
      unsubGate();
      window.removeEventListener('ilkkun_messages_v2_sse', onSse as EventListener);
      if (pollTimer != null) window.clearTimeout(pollTimer);
    };
  }, [activeRoomKey, userId, userName]);

  /** 운영관리자 상담 입력 중 — 회원 작성 시 서버 타이핑 표시 */
  useEffect(() => {
    if (!isAdminSupportRoom || !activeRoomKey || !userId || !v2ConsultOpen) {
      if (typingTimeoutRef.current != null) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      return;
    }
    const stored = loadStoredOwner('member', adminOwnerId);
    if (!stored) return;
    typingTimeoutRef.current = window.setTimeout(() => {
      typingTimeoutRef.current = null;
      if (!v2ConsultOpen) return;
      void postOwnerTyping({
        roomId: stored.roomId,
        ownerId: adminOwnerId,
        ownerToken: stored.ownerToken,
        active: composerDraft.trim().length > 0,
      }).catch((e) => {
        const msg = e instanceof Error ? e.message : '';
        if (msg.includes('409') || msg.includes('종료')) {
          setV2ConsultOpen(false);
        } else if (msg.includes('404')) {
          clearStoredOwner('member', adminOwnerId);
          setV2ConsultOpen(false);
          setV2RoomLost(true);
        }
      });
    }, 380);
    return () => {
      if (typingTimeoutRef.current != null) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, [composerDraft, isAdminSupportRoom, activeRoomKey, userId, adminOwnerId, v2ConsultOpen, v2RoomLost]);

  const restartAdminConsultation = useCallback(async () => {
    if (!userId || !activeRoomKey) return;
    try {
      clearStoredOwner('member', adminOwnerId);
      deleteTradeRoomCompletely(activeRoomKey);
      ensureAdminSupportTradeRoom({
        buyerUserId: userId,
        buyerDisplayName: userName,
        kind: adminSupportKind,
      });
      const created = await ensureMessagesV2Room({
        ownerKind: 'member',
        ownerId: adminOwnerId,
        ownerName: adminOwnerName,
      });
      const stored = { roomId: created.roomId, ownerToken: created.ownerToken };
      const d = await fetchMessagesV2Room({
        roomId: stored.roomId,
        ownerId: adminOwnerId,
        ownerToken: stored.ownerToken,
      });
      replaceTradeMessages(activeRoomKey, mapV2MessagesToTrade(d.messages, userId));
      setMessages(loadTradeMessagesForUser(activeRoomKey, userId));
      setV2ConsultOpen(true);
      setV2RoomLost(false);
      setComposerDraft('');
      showAppAlert('새 상담을 시작했습니다.');
      void postOwnerTyping({ ...stored, ownerId: adminOwnerId, active: false }).catch(() => {});
      setChatWindowKey((x) => x + 1);
    } catch (e) {
      showAppAlert(e instanceof Error ? e.message : '새 상담을 시작하지 못했습니다.');
    }
  }, [userId, activeRoomKey, adminOwnerId, adminOwnerName, userName]);

  /** 채팅 목록 화면에서도 관리자 답장 미읽음·미리보기·알림 반영 */
  useEffect(() => {
    if (!userId || activeRoomKey) return;
    const generalKey = adminSupportTradeRoomKey(userId);
    const adInqKey = adminSupportTradeRoomKey(userId, 'adInquiry');
    if (!loadTradeRoomMeta(generalKey) && !loadTradeRoomMeta(adInqKey)) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const general = await syncMemberAdminConsultFromV2(userId);
        const adInq = await syncMemberAdInquiryConsultFromV2(userId, {
          buyerDisplayName: displayLoginName,
        });
        applyRoomList();
        if (cancelled) return;
        if (general.status === 'lost' && adInq.status === 'lost') {
          setV2RoomLost(true);
        }
        const notifyIds = [...(general.newAdminMessageIds || []), ...(adInq.newAdminMessageIds || [])];
        for (const mid of notifyIds) {
          notifyMemberIncomingMessage(mid, {
            title: '운영관리자',
            bodyLine: INCOMING_MESSAGE_BODY,
            roomKey: general.roomKey || adInq.roomKey || adminSupportTradeRoomKey(userId),
          });
        }
      } catch {
        /* offline */
      }
    };
    void tick();
    const onSse = () => {
      void tick();
    };
    window.addEventListener('ilkkun_messages_v2_sse', onSse as EventListener);
    let pollTimer: number | null = null;
    const armPoll = () => {
      if (document.visibilityState !== 'visible' || !shouldAllowPeriodicHttpPoll('trade-chat-view')) {
        if (pollTimer != null) {
          window.clearTimeout(pollTimer);
          pollTimer = null;
        }
        return;
      }
      if (pollTimer != null) return;
      const pollMs = () =>
        RealtimeClient.instance.isSseConnected
          ? getMobileChatPollSseFallbackMs()
          : getMobileChatPollMs();
      const next = () => {
        pollTimer = window.setTimeout(async () => {
          if (
            !cancelled &&
            document.visibilityState === 'visible' &&
            shouldAllowPeriodicHttpPoll('trade-chat-view')
          ) {
            await tick();
            next();
          } else {
            pollTimer = null;
          }
        }, pollMs());
      };
      next();
    };
    armPoll();
    document.addEventListener('visibilitychange', armPoll);
    const unsubGate = subscribeEventDrivenGate(() => armPoll());
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', armPoll);
      unsubGate();
      window.removeEventListener('ilkkun_messages_v2_sse', onSse as EventListener);
      if (pollTimer != null) window.clearTimeout(pollTimer);
    };
  }, [userId, activeRoomKey, displayLoginName, applyRoomList]);

  const prevInboundTailIdRef = useRef<string | null>(null);
  useEffect(() => {
    prevInboundTailIdRef.current = null;
  }, [activeRoomKey]);

  const mySenderId = userId;

  /** 열린 채팅방: 상대 메시지 도착 시 알림 — 해당 방 보는 중이면 pushService 가 suppress */
  useEffect(() => {
    if (!activeRoomKey || !userId || messages.length === 0) return;
    const last = messages[messages.length - 1];
    const inbound = last.senderId !== mySenderId;
    if (!inbound) {
      prevInboundTailIdRef.current = last.id;
      return;
    }
    if (isAdminSupportRoom && last.senderId !== 'admin_inbox') {
      prevInboundTailIdRef.current = last.id;
      return;
    }
    if (prevInboundTailIdRef.current === null) {
      prevInboundTailIdRef.current = last.id;
      return;
    }
    if (last.id === prevInboundTailIdRef.current) return;
    prevInboundTailIdRef.current = last.id;
    notifyMemberIncomingMessage(last.id, {
      title: isAdminSupportRoom ? '운영관리자' : '일꾼',
      bodyLine: INCOMING_MESSAGE_BODY,
      roomKey: activeRoomKey,
    });
  }, [messages, mySenderId, activeRoomKey, userId, isAdminSupportRoom]);

  const peerName = useMemo(() => {
    if (!activeMeta) return '';
    if (activeMeta.buyerUserId === userId) return activeMeta.sellerDisplayName;
    return activeMeta.buyerDisplayName;
  }, [activeMeta, userId]);

  const outboundSenderName = useMemo(() => {
    if (!activeMeta) return userName;
    return mySenderId === activeMeta.buyerUserId
      ? activeMeta.buyerDisplayName
      : activeMeta.sellerDisplayName;
  }, [activeMeta, mySenderId, userName]);

  const onTradeSendOverride = useCallback(
    async (body: string, imageDataUrl?: string) => {
      if (!activeRoomKey || !activeMeta || !isAdminSupportRoom) return;
      const t = String(body || '')
        .replace(/^\[[^\]]+\]\s*/, '')
        .trim();
      const img = String(imageDataUrl || '').trim();
      if (!t && !img) return;
      const name = outboundSenderName || userName;

      // Optimistic UI update
      const tempMsgId = `m_pending_${Date.now()}`;
      const tempMsg = {
        id: tempMsgId,
        senderId: userId,
        senderName: name,
        text: t,
        timestamp: new Date().toISOString(),
        ...(img ? { imageDataUrl: img } : {}),
      };
      const currentMsgs = loadTradeMessagesForUser(activeRoomKey, userId);
      const optimisticMsgs = [...currentMsgs, tempMsg];
      replaceTradeMessages(activeRoomKey, optimisticMsgs);
      setMessages(optimisticMsgs);
      setComposerDraft('');

      // Run the actual API calls in the background without blocking the UI return
      void (async () => {
        let stored = loadStoredOwner('member', adminOwnerId);
        if (!stored) {
          try {
            const created = await ensureMessagesV2Room({
              ownerKind: 'member',
              ownerId: adminOwnerId,
              ownerName: adminOwnerName,
            });
            stored = { roomId: created.roomId, ownerToken: created.ownerToken };
          } catch (e) {
            showAppAlert('일시적인 네트워크 오류로 메시지를 보낼 수 없습니다.');
            replaceTradeMessages(activeRoomKey, currentMsgs);
            setMessages(currentMsgs);
            return;
          }
        }

        let check;
        try {
          check = await fetchMessagesV2Room({
            roomId: stored.roomId,
            ownerId: adminOwnerId,
            ownerToken: stored.ownerToken,
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : '';
          if (msg.includes('404')) {
            clearStoredOwner('member', adminOwnerId);
            setV2ConsultOpen(false);
            setV2RoomLost(true);
            showAppAlert('채팅방을 찾을 수 없습니다. 메세지 버튼을 다시 눌러 새 상담을 시작해 주세요.');
            replaceTradeMessages(activeRoomKey, currentMsgs);
            setMessages(currentMsgs);
            return;
          } else {
            showAppAlert('일시적인 네트워크 오류로 메시지를 보낼 수 없습니다. 잠시 후 다시 시도해주세요.');
            replaceTradeMessages(activeRoomKey, currentMsgs);
            setMessages(currentMsgs);
            return;
          }
        }
        
        if (check.room.status !== 'open') {
          showAppAlert('운영관리자가 이 상담을 종료했습니다. 새 상담을 시작하려면 아래 버튼을 눌러 주세요.');
          setV2ConsultOpen(false);
          replaceTradeMessages(activeRoomKey, currentMsgs);
          setMessages(currentMsgs);
          return;
        }
        
        try {
          await postOwnerMessage({
            roomId: stored.roomId,
            ownerId: adminOwnerId,
            ownerToken: stored.ownerToken,
            text: t,
            imageDataUrl: img || undefined,
            senderName: name,
          });
          if (v2ConsultOpen) {
            void postOwnerTyping({
              roomId: stored.roomId,
              ownerId: adminOwnerId,
              ownerToken: stored.ownerToken,
              active: false,
            }).catch(() => {});
          }
          const d = await fetchMessagesV2Room({
            roomId: stored.roomId,
            ownerId: adminOwnerId,
            ownerToken: stored.ownerToken,
          });
          replaceTradeMessages(activeRoomKey, mapV2MessagesToTrade(d.messages, userId));
          setMessages(loadTradeMessagesForUser(activeRoomKey, userId));
          setMetaTick((x) => x + 1);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '전송 실패';
          if (msg.includes('409') || msg.includes('종료')) {
            setV2ConsultOpen(false);
          }
          showAppAlert(msg);
          replaceTradeMessages(activeRoomKey, currentMsgs);
          setMessages(currentMsgs);
        }
      })();
    },
    [

      activeRoomKey,
      activeMeta,
      isAdminSupportRoom,
      outboundSenderName,
      userName,
      adminOwnerId,
      adminOwnerName,
      userId,
      tradeRoomComposerChrome,
    ],
  );

  const cleanupAdminSupportV2Room = useCallback(
    (ownerId: string, deleteFromServer: boolean = false) => {
      const stored = loadStoredOwner('member', ownerId);
      if (stored && deleteFromServer) {
        void leaveMessagesV2Room({
          roomId: stored.roomId,
          ownerId,
          ownerToken: stored.ownerToken,
        }).catch(() => {});
      }
      clearStoredOwner('member', ownerId);
    },
    [],
  );

  const handleLeaveRoom = () => {
    if (!activeRoomKey || !userId) return;
    const meta = loadTradeRoomMeta(activeRoomKey);
    const isAdmin = isAdminSupportTradeRoomMeta(meta);
    const leaveMsg = isAdmin
      ? '다중채팅상담 방을 나가시겠습니까? 왼쪽 하단 메시지 버튼에서 다시 열 수 있습니다.'
      : '이 채팅방을 나가시겠습니까? 채팅 내용은 PC 관리자 페이지에 저장되며, 목록에서는 삭제됩니다.';
    showAppConfirm(leaveMsg, {
      onYes: () => {
        try {
          const rk = activeRoomKey;
          localStorage.removeItem('ilkkun_trade_msg_v2_' + rk);
          localStorage.removeItem('ilkkun_trade_meta_v2_' + rk);
          localStorage.removeItem('ilkkun_trade_room_left_v2_' + rk);
          localStorage.removeItem('ilkkun_trade_read_v3_' + rk + '__' + userId);
          localStorage.removeItem('ilkkun_trade_clear_v1_' + rk + '__' + userId);
          const globalRaw = localStorage.getItem('ilkkun_trade_global_rooms_v2');
          if (globalRaw) {
            const arr = JSON.parse(globalRaw).filter((x: string) => x !== rk);
            localStorage.setItem('ilkkun_trade_global_rooms_v2', JSON.stringify(arr));
          }
        } catch (_e) {
          /* ignore */
        }
        if (isAdmin) {
          cleanupAdminSupportV2Room(adminOwnerId, true);
        }
        deleteTradeRoomCompletely(activeRoomKey);
        setActiveRoomKey(null);
        setComposerDraft('');
        if (openPayload) {
          onConsumedOpenPayload?.();
        }
        void applyRoomList();
      },
    });
  };

  const handleBackToList = useCallback(() => {
    if (activeRoomKey && userId) {
      const msgs = loadTradeMessagesForUser(activeRoomKey, userId);
      const meta = loadTradeRoomMeta(activeRoomKey);
      if (msgs.length === 0) {
        // 메시지 없이 나갔으면 방 완전 삭제(미개설 처리)
        if (isAdminSupportTradeRoomMeta(meta)) {
          cleanupAdminSupportV2Room(adminOwnerId, true);
        }
        deleteTradeRoomCompletely(activeRoomKey);
      } else {
        unmarkUserLeftTradeRoom(activeRoomKey, userId);
      }
    }
    setActiveRoomKey(null);
    if (openPayload) {
      onConsumedOpenPayload?.();
    }
    void applyRoomList();
  }, [activeRoomKey, userId, adminOwnerId, cleanupAdminSupportV2Room, applyRoomList, openPayload, onConsumedOpenPayload]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (!activeRoomKey) return;
      handleBackToList();
      e.preventDefault();
    };
    window.addEventListener('ilkkun-android-back', onHwBack);
    return () => window.removeEventListener('ilkkun-android-back', onHwBack);
  }, [activeRoomKey, handleBackToList]);

  if (!auth.isAuthenticated) {
    return (
      <div className={`flex h-full min-h-0 w-full flex-col overflow-hidden ${TRADE_CHAT_PAGE_BG}`}>
        <style>{`
          .ilkkun-hide-scrollbar::-webkit-scrollbar { display: none; width: 0; height: 0; }
          .ilkkun-hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>
        <header className="flex shrink-0 items-center gap-3 border-b border-cyan-500/10 bg-[#080b10]/92 px-3 pb-3 pt-12 backdrop-blur-xl sm:px-4">
          <MobilePremiumBackButton onClick={() => setCurrentView(AppView.MOBILE_DASHBOARD)} />
          <h1 className="flex items-center gap-2 text-lg font-bold text-cyan-100">
            {OPERATOR_CHAT_PAGE_TITLE}
          </h1>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-sm text-slate-400">
          로그인 후 이용할 수 있습니다.
        </div>
      </div>
    );
  }

  return (
    <div className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden ${TRADE_CHAT_PAGE_BG}`}>
      <div className={MOBILE_CHAT_PAGE_AMBIENT} aria-hidden />
      <style>{`
        .ilkkun-hide-scrollbar::-webkit-scrollbar { display: none; width: 0; height: 0; }
        .ilkkun-hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      {!activeRoomKey ? (
        <>
          <MobileAppTopBar
            pageTitle={OPERATOR_CHAT_PAGE_TITLE}
            displayLoginName={displayLoginName}
            setCurrentView={setCurrentView}
            onOpenMenu={() => toggleMenu?.(true)}
            className={TRADE_CHAT_TOPBAR_SHELL}
            headerBarClassName={TRADE_CHAT_TOPBAR_HEADER}
            userClassName={TRADE_CHAT_TOPBAR_USER}
            menuButtonClassName={TRADE_CHAT_TOPBAR_MENU_BTN}
            logoVariant="login"
            brandLogoVariant="pcAdmin"
            logoFocusRingClassName={TRADE_CHAT_TOPBAR_LOGO_FOCUS}
            hidePageTitleBar
            pageTitleBarTrailing={chatUnreadBadge}
          />
          <TradeChatSingleTitleBar title="채팅상담" icon={MessagesSquare} />
          <div className="relative z-[1] ilkkun-hide-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <PageUnderNoticeAdStrip pageAdSlotKey="chat" fallbackToMainWhenEmpty />
            <div className={`${TRADE_CHAT_PAGE_CONTENT_SHELL} pt-3 pb-2`}>
              <div className="relative w-full min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-cyan-400/45" size={16} />
                <input
                  type="text"
                  placeholder="채팅상담 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={TRADE_CHAT_SEARCH_INPUT}
                />
              </div>
            </div>

            <div className={`${TRADE_CHAT_PAGE_CONTENT_SHELL} pb-4 pt-2`}>
            {roomList.length === 0 ? (
              <div className="px-4 py-16 text-center text-sm leading-relaxed text-slate-400">
                <p>채팅상담 내역이 없습니다.</p>
                <p className="mt-2 text-xs text-slate-500">화면 하단 메시지 버튼으로 상담을 시작할 수 있습니다.</p>
              </div>
            ) : (
              roomList.filter((m) => {
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                const peerName = peerLabelForList(m, userId).toLowerCase();
                const cat = (m.categoryLabel || '').toLowerCase();
                const title = (m.topicTitle || '').toLowerCase();
                return peerName.includes(q) || cat.includes(q) || title.includes(q);
              }).map((m) => {
                const mySid = resolveMySenderIdForRoom(m, userId, []);
                const rowUnread = getUnreadCountForRoom(m.roomKey, userId, mySid);
                return (
                <button
                  key={m.roomKey}
                  type="button"
                  onClick={() => {
                    if (!isAdminSupportTradeRoomMeta(m)) return;
                    const kind = String(m.roomKey || '').startsWith('pc-admin-member-adinq__')
                      ? 'adInquiry'
                      : 'general';
                    setAdminSupportKind(kind);
                    const owner = resolveAdminSupportOwner(kind === 'adInquiry');
                    void (async () => {
                      try {
                        await ensureMessagesV2Room({
                          ownerKind: 'member',
                          ownerId: owner.ownerId,
                          ownerName: owner.ownerName,
                        });
                        setV2ConsultOpen(true);
                        setV2RoomLost(false);
                        setChatWindowKey((x) => x + 1);
                      } catch (e) {
                        console.error(e);
                        showAppAlert(e instanceof Error ? e.message : '채팅방을 열 수 없습니다.');
                        return;
                      }
                      setActiveRoomKey(m.roomKey);
                      markTradeRoomRead(m.roomKey, userId);
                      emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
                    })();
                  }}
                  className={TRADE_CHAT_ROOM_CARD}
                >
                  <div className={PREMIUM_CHAT_AVATAR_SHELL}>
                    <div className="flex h-full w-full items-center justify-center bg-[#05080c] p-0.5">
                      <IlkkunRocketTopBarLogo className="scale-[0.92]" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className={`truncate text-base ${rowUnread > 0 ? 'font-bold text-white' : 'font-semibold text-slate-200'}`}>
                        {peerLabelForList(m, userId)}
                      </span>
                      <span className="shrink-0 text-xs text-slate-500">
                        {new Date(m.updatedAt).toLocaleDateString('ko-KR')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-sm ${rowUnread > 0 ? 'font-medium text-slate-300' : 'text-slate-400'}`}>
                        <span className={PREMIUM_CHAT_CATEGORY_CHIP}>{m.categoryLabel}</span>
                        {m.lastMessagePreview || m.topicTitle}
                      </p>
                      {rowUnread > 0 ? (
                        <span className="flex min-h-[22px] min-w-[22px] items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-600 px-2 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(244,63,94,0.45)]">
                          {rowUnread > 99 ? '99+' : rowUnread}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );})
            )}
            </div>
          </div>
        </>
      ) : (
        <div className={`relative z-[1] flex min-h-0 flex-1 flex-col overflow-hidden ${TRADE_CHAT_PAGE_BG}`}>
          <header className={`z-[2] ${CHAT_ROOM_HEADER_BG} px-1 pb-0 pt-[max(env(safe-area-inset-top,0px),2.75rem)] pr-2`}>
            <div className="flex items-center gap-1 pb-2">
              <MobilePremiumBackButton onClick={handleBackToList} label="목록" ariaLabel="채팅 목록으로" />
              <div className="min-w-0 flex-1 px-1 text-center">
                <p className="ilkkun-brand-gugi truncate text-lg font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-100 via-sky-200 to-indigo-200">
                  채팅상담
                </p>
              </div>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="shrink-0 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 ilkkun-brand-gugi"
              >
                방 나가기
              </button>
            </div>
          </header>

          {v2TypingPeers.admin ? (
            <div className="flex shrink-0 items-center gap-2 border-b border-emerald-500/20 bg-emerald-500/[0.08] px-3 py-2 text-[11px] font-semibold text-emerald-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              운영관리자가 메시지를 입력하고 있습니다…
            </div>
          ) : null}

          {isAdminSupportRoom && v2RoomLost ? (
            <div className="flex shrink-0 flex-col items-center gap-3 border-t border-cyan-500/10 bg-white/[0.03] px-4 py-6 backdrop-blur-sm">
              <p className="text-center text-[13px] leading-relaxed text-slate-400">
                채팅방 연결이 끊어졌습니다.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveRoomKey(null);
                  void applyRoomList();
                }}
                className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-5 py-2.5 text-[13px] font-bold text-cyan-100 active:bg-cyan-500/25"
              >
                메세지 버튼으로 새 상담 시작
              </button>
            </div>
          ) : null}

          {activeRoomKey && userId && isAdminSupportRoom ? (
            <ChatWindow
              key={`chat-${chatWindowKey}`}
              roomId={activeRoomKey}
              currentUser={{ id: userId, name: userName }}
              title={peerName || '대화'}
              isSupportMode={false}
              className={MATCH_CHAT_WINDOW_SHELL_CLASS}
              matchMode
              jobMatchTradeRoomKey={activeRoomKey}
              hideHeader
              bareMatchLayout
              premiumMatchComposer={false}
              extendedMatchEmojiPicker
              tradeOutboundSenderId={mySenderId}
              tradeOutboundSenderName={outboundSenderName}
              onTradeSendOverride={isAdminSupportRoom ? onTradeSendOverride : undefined}
              composerDisabled={isAdminSupportRoom && !v2ConsultOpen}
              onComposerFocus={tradeRoomComposerChrome.onComposerFocus}
              onComposerBlur={tradeRoomComposerChrome.onComposerBlur}
              onComposerInputChange={setComposerDraft}
              onTradeRoomRead={() => {
                setMetaTick((x) => x + 1);
                void applyRoomList();
              }}
              onMessageSent={() => {
                if (activeRoomKey && userId) {
                  markTradeRoomRead(activeRoomKey, userId);
                  unmarkUserLeftTradeRoom(activeRoomKey, userId);
                }
                tradeRoomComposerChrome.afterMessageSent();
                setMetaTick((x) => x + 1);
                void applyRoomList();
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
};

function peerLabelForList(m: TradeRoomMeta, _userId: string): string {
  return m.sellerDisplayName || '운영관리자';
}

export default TradeChatView;
