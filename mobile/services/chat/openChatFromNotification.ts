/**
 * 푸시·알림창 탭 → 올바른 채팅 채널로 라우팅.
 * 1) 개인·기업 회원 1:1 (메뉴별 채팅 탭)
 * 2) 운영관리자 전용 상담 (TradeChatView / 메시지 버튼)
 */
import { AppView } from '../../types';
import {
  isAdminConsultTradeRoomKey,
  isMemberTradeChatRoomKey,
} from '../api/tradeChatRemoteSync';
import { loadTradeRoomMeta, type TradeRoomMeta } from './tradeChatStore';

export const PENDING_MEMBER_CHAT_SESSION_KEY = 'ilkkun_pending_member_chat_v1';

export type ChatNotificationChannel = 'member' | 'admin';

export type ChatNotificationOpenDetail = {
  view?: 'tradeChat' | 'notice';
  roomKey?: string | null;
  channel?: ChatNotificationChannel | string | null;
};

const MENU_PREFIX_PAGE: Record<string, string> = {
  guin: '구인',
  gujik: '구직',
  daily: '일당',
  alba: '아르바이트',
  errand: '심부름',
  auction: '상품판매',
  storeTransfer: '부동산',
  lease: '부동산',
};

export function isAdminSupportNotificationRoomKey(roomKey: string): boolean {
  const rk = String(roomKey || '').trim();
  if (!rk) return false;
  return (
    isAdminConsultTradeRoomKey(rk) ||
    rk.startsWith('pc-admin-member') ||
    rk.startsWith('t2_admin-support') ||
    rk.startsWith('mobile-site-inbox__')
  );
}

export function resolveMemberChatMenuPageTitle(
  roomKey: string,
  meta?: TradeRoomMeta | null,
): string {
  const rk = String(roomKey || '').trim();
  const prefix = rk.match(/^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_/)?.[1];
  if (prefix && MENU_PREFIX_PAGE[prefix]) return MENU_PREFIX_PAGE[prefix];

  const fromMeta = String(
    meta?.matchSourcePage ||
      meta?.listPageTitle ||
      meta?.pageTitle ||
      meta?.categoryLabel ||
      '',
  )
    .replace(/\s*매칭\s*$/, '')
    .trim();
  if (fromMeta.includes('구인')) return '구인';
  if (fromMeta.includes('구직')) return '구직';
  if (fromMeta.includes('일당')) return '일당';
  if (fromMeta.includes('아르바이트')) return '아르바이트';
  if (fromMeta.includes('심부름')) return '심부름';
  if (fromMeta.includes('폐업') || fromMeta.includes('상품판매') || fromMeta.includes('상품경매')) return '상품판매';
  if (fromMeta.includes('승계') || fromMeta.includes('임대') || fromMeta.includes('부동산')) return '부동산';
  return '구인';
}

export function stashPendingMemberChatRoom(roomKey: string, pageTitle: string): void {
  const rk = String(roomKey || '').trim();
  const page = String(pageTitle || '').trim();
  if (!rk || !page) return;
  try {
    sessionStorage.setItem(
      PENDING_MEMBER_CHAT_SESSION_KEY,
      JSON.stringify({ roomKey: rk, pageTitle: page, ts: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

export function peekPendingMemberChatRoom(pageTitle: string): string | null {
  try {
    const raw = sessionStorage.getItem(PENDING_MEMBER_CHAT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { roomKey?: string; pageTitle?: string };
    if (String(parsed?.pageTitle || '').trim() !== String(pageTitle || '').trim()) return null;
    return String(parsed?.roomKey || '').trim() || null;
  } catch {
    return null;
  }
}

export function consumePendingMemberChatRoom(pageTitle: string): string | null {
  const rk = peekPendingMemberChatRoom(pageTitle);
  if (!rk) return null;
  try {
    sessionStorage.removeItem(PENDING_MEMBER_CHAT_SESSION_KEY);
  } catch {
    /* ignore */
  }
  return rk;
}

export function dispatchOpenMemberChatRoom(roomKey: string, pageTitle: string): void {
  const rk = String(roomKey || '').trim();
  const page = String(pageTitle || '').trim();
  if (!rk || !page) return;
  try {
    window.dispatchEvent(
      new CustomEvent('ilkkun-open-member-chat-room', {
        detail: { roomKey: rk, pageTitle: page },
      }),
    );
  } catch {
    /* ignore */
  }
}

/** 푸시·알림 탭 payload → 회원 1:1 / 운영관리자 채널 구분 */
export function resolveChatNotificationRoute(
  detail: ChatNotificationOpenDetail | null | undefined,
): { channel: ChatNotificationChannel; roomKey: string | null; view: 'tradeChat' | 'notice' } {
  const view = detail?.view === 'notice' ? 'notice' : 'tradeChat';
  const roomKey = String(detail?.roomKey || '').trim() || null;
  const channelHint = String(detail?.channel || '').trim().toLowerCase();

  if (channelHint === 'admin') {
    return { channel: 'admin', roomKey, view: 'tradeChat' };
  }
  if (channelHint === 'member' && roomKey && isMemberTradeChatRoomKey(roomKey)) {
    return { channel: 'member', roomKey, view: 'tradeChat' };
  }
  if (roomKey && isMemberTradeChatRoomKey(roomKey)) {
    return { channel: 'member', roomKey, view: 'tradeChat' };
  }
  if (roomKey && isAdminSupportNotificationRoomKey(roomKey)) {
    return { channel: 'admin', roomKey, view: 'tradeChat' };
  }
  return { channel: 'admin', roomKey: null, view };
}

export type OpenChatFromNotificationActions = {
  setCurrentView: (view: AppView) => void;
  setSubPageTitle: (title: string) => void;
  openAdminSupportChat: () => void;
  openNoticeView: () => void;
};

/** MobileApp·FCM·SW 공통 — 알림 탭 시 올바른 채팅 화면으로 이동 */
export function openChatViewFromNotification(
  detail: ChatNotificationOpenDetail | null | undefined,
  actions: OpenChatFromNotificationActions,
): void {
  const route = resolveChatNotificationRoute(detail);
  if (route.view === 'notice') {
    actions.openNoticeView();
    return;
  }

  if (route.channel === 'member' && route.roomKey) {
    const meta = loadTradeRoomMeta(route.roomKey);
    const pageTitle = resolveMemberChatMenuPageTitle(route.roomKey, meta);
    stashPendingMemberChatRoom(route.roomKey, pageTitle);
    actions.setSubPageTitle(pageTitle);
    actions.setCurrentView(AppView.MOBILE_JOB_POSTING);
    dispatchOpenMemberChatRoom(route.roomKey, pageTitle);
    return;
  }

  actions.setCurrentView(AppView.MOBILE_TRADE_CHAT);
  actions.openAdminSupportChat();
}
