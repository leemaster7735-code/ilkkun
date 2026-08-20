import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { resolveMemberRepImageUrl, resolveEffectiveLoginId } from '../profile/memberRepImage';
import {
  isAdminSupportTradeRoomMeta,
  isJobMatchTradeRoomMeta,
  type TradeRoomMeta,
} from './tradeChatStore';

function listingImageUrl(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  return resolveBackendMediaUrl(s) || s;
}

/**
 * 채팅 목록 썸네일.
 * 사진은 "위치(등록자/신청자)" 가 아니라 "계정 유형" 으로 결정:
 *   기업회원 → 매장사진(storePhoto), 개인회원 → 증명사진(profile).
 * role 인자를 생략하면 resolveMemberRepImageUrl 이 프로필의 실제 role 로 판단한다.
 */
export function resolveTradeRoomListImageUrl(
  meta: TradeRoomMeta,
  viewerUserId: string,
): string {
  const viewer = resolveEffectiveLoginId(viewerUserId);
  if (isAdminSupportTradeRoomMeta(meta)) {
    return resolveMemberRepImageUrl(viewer);
  }
  if (isJobMatchTradeRoomMeta(meta)) {
    const isBuyer = meta.buyerUserId === viewer;
    const peerId = isBuyer ? meta.sellerSideId : meta.buyerUserId;
    /** role 미지정 — 상대 계정 유형(기업/개인)에 맞춰 매장/증명 자동 선택 */
    const fromMember = resolveMemberRepImageUrl(peerId);
    if (fromMember) return fromMember;
    /** 프로필 사진이 없으면 매물(매장) 이미지로 폴백 */
    return listingImageUrl(meta.imageUrl || '');
  }
  /** 일반 1:1 거래 채팅도 상대 프로필 사진 우선, 없으면 매물 이미지 폴백 */
  const isBuyer = meta.buyerUserId === viewer;
  const peerId = isBuyer ? meta.sellerSideId : meta.buyerUserId;
  const fromMember = resolveMemberRepImageUrl(peerId);
  if (fromMember) return fromMember;
  return listingImageUrl(meta.imageUrl || '');
}

/**
 * 매칭 채팅 상단바 — 등록자 사진.
 * 등록자가 기업회원이면 매장사진, 개인회원이면 증명사진(계정 유형 기준).
 */
export function resolveJobMatchRegistrantImageUrl(meta: TradeRoomMeta): string {
  const sellerId = String(meta.sellerSideId || '').trim();
  if (sellerId && !sellerId.startsWith('owner:')) {
    const fromMember = resolveMemberRepImageUrl(sellerId);
    if (fromMember) return fromMember;
  }
  return listingImageUrl(meta.imageUrl || '');
}

/**
 * 매칭 채팅 상단바 — 신청자 사진.
 * 신청자가 기업회원이면 매장사진, 개인회원이면 증명사진(계정 유형 기준).
 */
export function resolveJobMatchApplicantImageUrl(meta: TradeRoomMeta): string {
  return resolveMemberRepImageUrl(meta.buyerUserId);
}
