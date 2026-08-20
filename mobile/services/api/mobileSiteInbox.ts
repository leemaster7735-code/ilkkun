/**
 * 모바일 전역 문의 → Node `POST /api/trade-chat/sync`
 * PC 관리자 채팅정보: `GET /api/admin/trade-chats` · 동일 저장소(trade-chat-rooms.json).
 */
import { PC_ADMIN_MULTICHAT_CATEGORY } from '../constants/pcAdminMultichatCategory';
import { syncTradeChatRoomToServer } from './tradeChatRemoteSync';

/** @deprecated 단일 방 — 스레드는 `guestSiteInboxRoomKey` 사용 */
export const MOBILE_SITE_INBOX_ROOM_KEY = 'mobile-site-inbox';

export { PC_ADMIN_MULTICHAT_CATEGORY } from '../constants/pcAdminMultichatCategory';

/** 비회원 기기별 스레드 (공개 조회 GET /api/trade-chat/public-room) */
export function guestSiteInboxRoomKey(guestId: string): string {
  return `mobile-site-inbox__${guestId}`;
}

/** 로그인 회원 ↔ PC 운영관리자 상담 스레드 */
export function memberPcAdminRoomKey(userId: string): string {
  return `pc-admin-member__${userId}`;
}

export type SendMobileSiteInboxPayload = {
  text: string;
  imageDataUrl?: string;
  senderId: string;
  senderName: string;
  viewLabel?: string;
};

export type SendMemberPcAdminConsultationPayload = SendMobileSiteInboxPayload;

/** (레거시·스크립트) 비회원 문의 — 방 키는 게스트 ID 기준 스레드 */
export async function sendMobileSiteInboxToAdmin(p: SendMobileSiteInboxPayload): Promise<void> {
  const roomKey = guestSiteInboxRoomKey(p.senderId);
  const now = new Date().toISOString();
  const id = `site_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const tag = p.viewLabel ? `[${p.viewLabel}] ` : '';
  const body = `${tag}${p.text}`.trim();
  if (!body && !p.imageDataUrl) {
    throw new Error('내용을 입력하거나 사진을 첨부해 주세요.');
  }
  await syncTradeChatRoomToServer({
    roomKey,
    meta: {
      roomKey,
      listingId: 'site-inbox',
      buyerUserId: p.senderId,
      buyerDisplayName: p.senderName,
      sellerSideId: 'admin_inbox',
      sellerDisplayName: '운영관리자',
      categoryLabel: PC_ADMIN_MULTICHAT_CATEGORY,
      topicTitle: '모바일 비회원 문의',
      priceLabel: '',
      createdAt: now,
      updatedAt: now,
    },
    message: {
      id,
      senderId: p.senderId,
      senderName: p.senderName,
      text: body || '(사진)',
      timestamp: now,
      imageDataUrl: p.imageDataUrl,
    },
  });
}

/** 회원 → PC 관리자 다중채팅상담(동일 저장소) */
export async function sendMemberPcAdminConsultationMessage(p: SendMemberPcAdminConsultationPayload): Promise<void> {
  const roomKey = memberPcAdminRoomKey(p.senderId);
  const now = new Date().toISOString();
  const id = `mbr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const tag = p.viewLabel ? `[${p.viewLabel}] ` : '';
  const body = `${tag}${p.text}`.trim();
  if (!body && !p.imageDataUrl) {
    throw new Error('내용을 입력하거나 사진을 첨부해 주세요.');
  }
  await syncTradeChatRoomToServer({
    roomKey,
    meta: {
      roomKey,
      listingId: 'member-pc-admin-chat',
      buyerUserId: p.senderId,
      buyerDisplayName: p.senderName,
      sellerSideId: 'admin_inbox',
      sellerDisplayName: '운영관리자',
      categoryLabel: PC_ADMIN_MULTICHAT_CATEGORY,
      topicTitle: '회원·운영관리자 상담',
      priceLabel: '',
      createdAt: now,
      updatedAt: now,
    },
    message: {
      id,
      senderId: p.senderId,
      senderName: p.senderName,
      text: body || '(사진)',
      timestamp: now,
      imageDataUrl: p.imageDataUrl,
    },
  });
}
