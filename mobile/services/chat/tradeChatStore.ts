import { getMobileChatPollDisconnectedMs, getMobileListPollMs } from '../../constants/mobileTiming';
import { shouldAllowPeriodicHttpPoll } from '../realtime/eventDrivenPollPolicy';
import { isClosureAuctionSubPageTitle } from '../../utils/closureAuctionPage';
import { isListingAlba, isListingDailyWage } from '../../components/mobile/utils/jobListingKind';
import { PC_ADMIN_MULTICHAT_CATEGORY } from '../constants/pcAdminMultichatCategory';
import { memberPcAdminRoomKey } from '../api/mobileSiteInbox';
import { isErrandCategoryRow, ERRAND_SUBPAGE_OR_LIST_CONTEXT } from '@ilkkun/errand-rules';
import { emitEvent, EVENT_TOPICS, subscribeToEvent } from '@ilkkun/api'; // 🔄 이벤트 버스 통합
import { resolveMemberRepImageUrl } from '../profile/memberRepImage';
import { UserRole } from '../../types';
import { isMemberTradeChatRoomKey, isValidTradeChatRoomKey } from '../api/tradeChatRemoteSync';
import { TRADE_CHAT_BC, tradeChatBcName } from './tradeChatBcConstants';
import {
  menuScopeFromTradeRoomKey,
  menuScopeHasActiveProgressChat,
} from '../menuIsolation/menuActiveProgressTradeChat';
import { GUIN_MH_SYNC_EVENT } from '../guin/guinMhSyncEvents';
import { SEEKER_MH_SYNC_EVENT } from '../gujik/gujikMhSyncEvents';
import { DAILY_MH_SYNC_EVENT } from '../daily/dailyMhSyncEvents';
import { ALBA_MH_SYNC_EVENT } from '../alba/albaMhSyncEvents';
import { RECRUIT_MH_SYNC_EVENT } from '../matchHistory/recruitMatchSyncEvents';

function scheduleSyncTradeChatRoomToServer(payload: {
  roomKey: string;
  meta: unknown;
  message?: unknown;
}): void {
  const roomKey = String(payload?.roomKey || '').trim();
  if (!roomKey || !isMemberTradeChatRoomKey(roomKey)) return;
  void import('../api/tradeChatRemoteSync').then(({ syncTradeChatRoomToServer }) => {
    void syncTradeChatRoomToServer(payload).catch(() => {});
  });
}

/**
 * 부동산·상품경매(폐업제품)·상점임대 1:1 채팅 (로컬 저장 + BroadcastChannel)
 */

function getListingId(item: any): string | number | undefined {
  if (!item) return undefined;
  if (item.id !== undefined && item.id !== null) return item.id;
  if (item.jobId !== undefined && item.jobId !== null) return item.jobId;
  if (item.no !== undefined && item.no !== null) return item.no;
  if (item.postId !== undefined && item.postId !== null) return item.postId;
  if (item._id !== undefined && item._id !== null) return item._id;
  return undefined;
}

export { TRADE_CHAT_BC } from './tradeChatBcConstants';

const MENU_SCOPE_RE = /^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_(.+)$/;

/** roomKey 접두사로 메뉴 스코프 추출 — 저장소·BC 분리 */
function menuScopeFromRoomKey(roomKey: string): string {
  const m = MENU_SCOPE_RE.exec(String(roomKey || ''));
  return m ? m[1] : 'shared';
}

/** 레거시(무스코프) 접두사 — 폴백 읽기 전용 */
const LEGACY_MSG_PREFIX = 'ilkkun_trade_msg_v2_';
const LEGACY_META_PREFIX = 'ilkkun_trade_meta_v2_';
const LEGACY_INDEX_PREFIX = 'ilkkun_trade_idx_v2_';
const LEGACY_GLOBAL_ROOMS_KEY = 'ilkkun_trade_global_rooms_v2';

function msgPrefix(scope: string): string {
  return scope === 'shared' ? LEGACY_MSG_PREFIX : `ilkkun_trade_msg_v2_${scope}_`;
}
function metaPrefix(scope: string): string {
  return scope === 'shared' ? LEGACY_META_PREFIX : `ilkkun_trade_meta_v2_${scope}_`;
}
function indexPrefix(scope: string): string {
  return scope === 'shared' ? LEGACY_INDEX_PREFIX : `ilkkun_trade_idx_v2_${scope}_`;
}
function globalRoomsKey(scope: string): string {
  return scope === 'shared' ? LEGACY_GLOBAL_ROOMS_KEY : `ilkkun_trade_global_rooms_v2_${scope}`;
}

/** @deprecated 스캔용 — syncTradeReserved 등에서 메뉴별 접두사 순회 */
const META_PREFIX = LEGACY_META_PREFIX;

/** 방별 나간 사용자 id (목록에서 숨김, 재입장 시 제거) */
const roomLeftStorageKey = (roomKey: string) => `ilkkun_trade_room_left_v2_${roomKey}`;

function readLeftUsersForRoom(roomKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(roomLeftStorageKey(roomKey));
    if (!raw) return new Set();
    const p = JSON.parse(raw);
    return new Set(Array.isArray(p) ? p.filter((x: unknown) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeLeftUsersForRoom(roomKey: string, ids: Set<string>) {
  try {
    localStorage.setItem(roomLeftStorageKey(roomKey), JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export function userHasLeftTradeRoom(roomKey: string, userId: string): boolean {
  if (!userId) return false;
  return readLeftUsersForRoom(roomKey).has(userId);
}

export function markUserLeftTradeRoom(roomKey: string, userId: string) {
  if (!userId) return;
  const s = readLeftUsersForRoom(roomKey);
  s.add(userId);
  writeLeftUsersForRoom(roomKey, s);
}

export function unmarkUserLeftTradeRoom(roomKey: string, userId: string) {
  if (!userId) return;
  const s = readLeftUsersForRoom(roomKey);
  s.delete(userId);
  writeLeftUsersForRoom(roomKey, s);
}

export type TradeChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  /** 첨부 이미지 (data URL, 용량 작게 압축 권장) */
  imageDataUrl?: string;
};

export type TradeRoomMeta = {
  roomKey: string;
  listingId: string;
  buyerUserId: string;
  /** 구매·신청 측 회원번호(있으면 PC 관리자 채팅정보에 표시) */
  buyerMemberNo?: string;
  sellerSideId: string;
  /** 판매·등록 측 회원번호 */
  sellerMemberNo?: string;
  categoryLabel: string;
  topicTitle: string;
  priceLabel: string;
  imageUrl?: string;
  /** 매물 주소 — 채팅 화면 도착지 지도용 */
  address?: string;
  /** 점포임대(구 상가임대·상점임대) 금액정보 — 정렬 표시용 */
  contractType?: '매매' | '전세' | '월세' | string;
  deposit?: string;
  monthlyRent?: string;
  keyMoney?: string;
  saleAmount?: string;
  jeonseDeposit?: string;
  managementFee?: string;
  gasType?: string;
  areaM2?: string;
  areaPyeong?: string;
  extraImageUrls?: string[];
  tradeReserved: boolean;
  sellerDisplayName: string;
  buyerDisplayName: string;
  updatedAt: string;
  lastMessagePreview?: string;
  /** 매칭 취소 시각 — 있으면 이후 메시지 전송 불가 */
  closedAt?: string | null;
};

export function tradeRoomKey(
  listingId: string | number,
  buyerUserId: string,
  menuScope?: string,
): string {
  const base = `t2_${String(listingId)}_b_${buyerUserId}`;
  const scope = String(menuScope || '').trim();
  return scope ? `${scope}_${base}` : base;
}

/** 메뉴 스코프 roomKey → 레거시(무스코프) 키 폴백 */
export function legacyTradeRoomKeyFromScoped(roomKey: string): string | null {
  const m = /^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_(t2_.+)$/.exec(
    String(roomKey || ''),
  );
  return m ? m[2] : null;
}

/** 레거시 로컬 방 식별(구 `t2_admin-support_b_*`) — 신규는 `memberPcAdminRoomKey` 와 동일 키 사용 */
export const ADMIN_SUPPORT_LISTING_ID = 'admin-support';
export const ADMIN_SUPPORT_AD_INQUIRY_LISTING_ID = 'admin-support-ad-inquiry';

/** 회원 ↔ PC 관리자 다중채팅 — `sendMemberPcAdminConsultationMessage` / 공개조회와 동일 roomKey */
export function adminSupportTradeRoomKey(
  buyerUserId: string,
  kind: 'general' | 'adInquiry' = 'general',
): string {
  if (kind === 'adInquiry') return `pc-admin-member-adinq__${buyerUserId}`;
  return memberPcAdminRoomKey(buyerUserId);
}

/** 구인·구직·일당·아르바이트·심부름·상품판매·부동산 등 매칭·거래 1:1 (운영 상담 제외) */
export function isJobMatchTradeRoomMeta(meta: TradeRoomMeta | null | undefined): boolean {
  if (!meta) return false;
  if (isAdminSupportTradeRoomMeta(meta)) return false;
  const label = String(meta.categoryLabel || '');
  if (label.includes('운영관리자') || label.includes('운영 상담') || label.includes('운영채팅')) {
    return false;
  }
  return label.includes('매칭') || label.includes('거래');
}

export function isAdminSupportTradeRoomMeta(meta: TradeRoomMeta | null | undefined): boolean {
  if (!meta) return false;
  const lid = String(meta.listingId);
  if (lid === 'member-pc-admin-chat') return true;
  if (lid === 'member-pc-admin-chat-adinq') return true;
  if (lid === ADMIN_SUPPORT_LISTING_ID) return true;
  if (lid === ADMIN_SUPPORT_AD_INQUIRY_LISTING_ID) return true;
  if (String(meta.roomKey || '').startsWith('pc-admin-member-adinq__')) return true;
  return String(meta.roomKey || '').startsWith('pc-admin-member__');
}

/**
 * 로그인 회원용 운영(관리자) 1:1 방 — 채팅 탭에서 메시지 저장·방 나가기·동기화.
 * PC 관리자 측 상대 표시명은 meta.sellerDisplayName(운영관리자).
 */
export function ensureAdminSupportTradeRoom(params: {
  buyerUserId: string;
  buyerDisplayName: string;
  buyerMemberNo?: string;
  kind?: 'general' | 'adInquiry';
}): TradeRoomMeta {
  const buyerUserId = String(params.buyerUserId || '').trim();
  if (!buyerUserId) throw new Error('회원 정보가 없습니다.');
  const kind = params.kind === 'adInquiry' ? 'adInquiry' : 'general';

  const roomKey = adminSupportTradeRoomKey(buyerUserId, kind);
  const existing = loadTradeRoomMeta(roomKey);
  const buyerNo = String(params.buyerMemberNo || existing?.buyerMemberNo || '').trim();
  const memberPhoto = resolveMemberRepImageUrl(buyerUserId);

  const meta: TradeRoomMeta = {
    roomKey,
    listingId: kind === 'adInquiry' ? 'member-pc-admin-chat-adinq' : 'member-pc-admin-chat',
    buyerUserId,
    sellerSideId: 'admin_inbox',
    categoryLabel: kind === 'adInquiry' ? '광고문의다중채팅상담' : PC_ADMIN_MULTICHAT_CATEGORY,
    topicTitle: kind === 'adInquiry' ? '광고문의 · 운영관리자' : '회원 · 운영관리자',
    priceLabel: '',
    tradeReserved: false,
    sellerDisplayName: '운영관리자',
    buyerDisplayName: String(params.buyerDisplayName || '').trim() || '회원',
    ...(memberPhoto ? { imageUrl: memberPhoto } : {}),
    ...(buyerNo ? { buyerMemberNo: buyerNo } : {}),
    updatedAt: new Date().toISOString(),
    lastMessagePreview: existing?.lastMessagePreview,
  };
  saveTradeRoomMeta(meta);
  addToIndex(buyerUserId, roomKey);
  addToIndex(meta.sellerSideId, roomKey);
  addGlobalRoomKey(roomKey);
  unmarkUserLeftTradeRoom(roomKey, buyerUserId);
  return meta;
}

const metaStorageKey = (roomKey: string) => {
  const scope = menuScopeFromRoomKey(roomKey);
  return metaPrefix(scope) + roomKey;
};
const msgStorageKey = (roomKey: string) => {
  const scope = menuScopeFromRoomKey(roomKey);
  return msgPrefix(scope) + roomKey;
};
const indexKeyForUser = (userId: string, scope = 'shared') => indexPrefix(scope) + userId;

function emitTradeChatBroadcast(roomKey: string, payload: unknown): void {
  const scope = menuScopeFromRoomKey(roomKey);
  for (const name of [tradeChatBcName(scope), TRADE_CHAT_BC]) {
    try {
      if (typeof BroadcastChannel === 'undefined') break;
      const bc = new BroadcastChannel(name);
      bc.postMessage(payload);
      bc.close();
    } catch {
      /* ignore */
    }
  }
}

/** 판매자 측 안정 ID (등록 시 authorUserId 권장) */
export function getSellerSideId(item: any): string {
  if (item?.authorUserId && String(item.authorUserId).trim()) return String(item.authorUserId).trim();
  const id = getListingId(item);
  return id != null ? `owner:${String(id)}` : 'owner:unknown';
}

const ALL_TRADE_SCOPES = [
  'shared',
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
] as const;

function readIndexForScope(userId: string, scope: string): string[] {
  try {
    const raw = localStorage.getItem(indexKeyForUser(userId, scope));
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndexForScope(userId: string, scope: string, keys: string[]) {
  try {
    localStorage.setItem(
      indexKeyForUser(userId, scope),
      JSON.stringify([...new Set(keys)].slice(-200)),
    );
  } catch {
    /* ignore */
  }
}

/** 목록용 — 전 메뉴 인덱스 합집합 (메뉴 필터는 호출측 categoryLabel) */
function readIndex(userId: string): string[] {
  const out: string[] = [];
  for (const scope of ALL_TRADE_SCOPES) {
    out.push(...readIndexForScope(userId, scope));
  }
  return [...new Set(out)];
}

function addToIndex(userId: string, roomKey: string) {
  const scope = menuScopeFromRoomKey(roomKey);
  const cur = readIndexForScope(userId, scope);
  if (cur.includes(roomKey)) return;
  writeIndexForScope(userId, scope, [roomKey, ...cur]);
}

function readGlobalRoomKeysForScope(scope: string): string[] {
  try {
    const raw = localStorage.getItem(globalRoomsKey(scope));
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function readGlobalRoomKeys(): string[] {
  const out: string[] = [];
  for (const scope of ALL_TRADE_SCOPES) {
    out.push(...readGlobalRoomKeysForScope(scope));
  }
  return [...new Set(out)];
}

function addGlobalRoomKey(roomKey: string) {
  try {
    const scope = menuScopeFromRoomKey(roomKey);
    const cur = readGlobalRoomKeysForScope(scope);
    if (cur.includes(roomKey)) return;
    localStorage.setItem(globalRoomsKey(scope), JSON.stringify([roomKey, ...cur].slice(0, 400)));
  } catch {
    /* ignore */
  }
}

function removeFromIndex(userId: string, roomKey: string) {
  if (!userId) return;
  const scope = menuScopeFromRoomKey(roomKey);
  writeIndexForScope(
    userId,
    scope,
    readIndexForScope(userId, scope).filter((k) => k !== roomKey),
  );
}

function removeGlobalRoomKey(roomKey: string) {
  try {
    const scope = menuScopeFromRoomKey(roomKey);
    localStorage.setItem(
      globalRoomsKey(scope),
      JSON.stringify(readGlobalRoomKeysForScope(scope).filter((k) => k !== roomKey)),
    );
  } catch {
    /* ignore */
  }
}

/** 매칭 채팅: 메시지 없이 나갔을 때 방·목록 인덱스 제거(첫 전송 전 미개설 처리) */
export function abandonEmptyJobMatchTradeRoom(roomKey: string): void {
  const rk = String(roomKey || '').trim();
  if (!rk) return;
  if (loadTradeMessages(rk).length > 0) return;
  deleteTradeRoomCompletely(rk);
}

/**
 * 매칭 1:1 채팅 방 나가기 — 본인 목록에서만 숨김. 서버(DB) 기록은 유지(PC 관리자 채팅정보).
 * 메시지가 없으면 미개설 방으로 완전 삭제.
 */
export function leaveJobMatchTradeRoomForUser(roomKey: string, userId: string): void {
  const rk = String(roomKey || '').trim();
  const uid = String(userId || '').trim();
  if (!rk || !uid) return;

  if (loadTradeMessages(rk).length === 0) {
    deleteTradeRoomCompletely(rk);
    return;
  }

  markUserLeftTradeRoom(rk, uid);
  removeFromIndex(uid, rk);
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey: rk });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
}

/** 방 완전 삭제 — 메시지·메타·인덱스·글로벌 키·읽음/초기화 상태 전부 제거 */
export function deleteTradeRoomCompletely(roomKey: string): void {
  const rk = String(roomKey || '').trim();
  if (!rk) return;
  const meta = loadTradeRoomMeta(rk);

  try {
    localStorage.removeItem(msgStorageKey(rk));
    localStorage.removeItem(metaStorageKey(rk));
    localStorage.removeItem(roomLeftStorageKey(rk));
  } catch {
    /* ignore */
  }

  // read / clear state 도 삭제 (모든 사용자 대상)
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith(READ_PREFIX) && k.includes(rk)) {
        localStorage.removeItem(k);
      }
      if (k.startsWith(CLEAR_PREFIX) && k.includes(rk)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    /* ignore */
  }

  if (meta) {
    removeFromIndex(meta.buyerUserId, rk);
    removeFromIndex(meta.sellerSideId, rk);
  }
  removeGlobalRoomKey(rk);

  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey: rk });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
}

/** 메시지 없이 나갔을 때 방 완전 제거 (1:1 trade room 공용) */
export function abandonEmptyTradeRoom(roomKey: string, userId: string): void {
  const rk = String(roomKey || '').trim();
  if (!rk || !userId) return;
  if (loadTradeMessages(rk).length > 0) return;
  deleteTradeRoomCompletely(rk);
}

export function loadTradeRoomMeta(roomKey: string): TradeRoomMeta | null {
  try {
    const tryParse = (raw: string | null) => {
      if (!raw) return null;
      const p = JSON.parse(raw);
      return p && typeof p === 'object' ? (p as TradeRoomMeta) : null;
    };
    let meta = tryParse(localStorage.getItem(metaStorageKey(roomKey)));
    if (meta) return meta;
    /** 구버전: 스코프 없는 접두사 */
    meta = tryParse(localStorage.getItem(LEGACY_META_PREFIX + roomKey));
    if (meta) return meta;
    const legacy = legacyTradeRoomKeyFromScoped(roomKey);
    if (legacy) {
      meta = tryParse(localStorage.getItem(metaStorageKey(legacy)));
      if (meta) return meta;
      meta = tryParse(localStorage.getItem(LEGACY_META_PREFIX + legacy));
      if (meta) return meta;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTradeRoomMeta(meta: TradeRoomMeta) {
  try {
    localStorage.setItem(metaStorageKey(meta.roomKey), JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}

/** 동일 listing의 모든 방 메타에 예약중 반영 */
export function syncTradeReservedOnListing(listingId: string | number, tradeReserved: boolean) {
  const lid = String(listingId);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.includes('ilkkun_trade_meta_v2_')) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const meta = JSON.parse(raw) as TradeRoomMeta;
      if (meta?.listingId === lid) {
        saveTradeRoomMeta({ ...meta, tradeReserved, updatedAt: new Date().toISOString() });
      }
    }
  } catch {
    /* ignore */
  }
}

/**
 * @param userId 로그인 회원 id
 * @param ownedListingIds 내가 등록한 매물 id 문자열 목록 (sellerSideId가 owner:listingId 인 방 매칭용)
 * @param opts.scopes 지정 시 해당 저장 스코프만 읽음. 운영 상담은 `shared` 만, 메뉴 매칭은 메뉴 id(+레거시 shared).
 */
export function listTradeRoomsForUser(
  userId: string,
  ownedListingIds: string[],
  opts?: { scopes?: readonly string[] },
): TradeRoomMeta[] {
  const owned = new Set(ownedListingIds.map(String));
  const scopes = opts?.scopes?.length ? opts.scopes : ALL_TRADE_SCOPES;
  const keys = new Set<string>();
  for (const scope of scopes) {
    for (const k of readGlobalRoomKeysForScope(scope)) keys.add(k);
    for (const k of readIndexForScope(userId, scope)) keys.add(k);
  }
  const metas: TradeRoomMeta[] = [];
  keys.forEach((roomKey) => {
    const m = loadTradeRoomMeta(roomKey);
    if (!m) return;
    if (userHasLeftTradeRoom(roomKey, userId)) return;
    if (m.buyerUserId === userId) {
      metas.push(m);
      return;
    }
    if (m.sellerSideId === userId) {
      metas.push(m);
      return;
    }
    if (m.sellerSideId.startsWith('owner:')) {
      const lid = m.sellerSideId.slice(6);
      if (owned.has(lid)) metas.push(m);
    }
  });
  metas.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return metas;
}

/** 운영관리자 상담 방만 — 메뉴 매칭 레지스트리·타 메뉴 스코프를 읽지 않음 */
export function listAdminSupportTradeRoomsForUser(userId: string): TradeRoomMeta[] {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  return listTradeRoomsForUser(uid, [], { scopes: ['shared'] }).filter(isAdminSupportTradeRoomMeta);
}

function topicFromItem(item: any, listPageTitle: string): { title: string; price: string; image?: string } {
  const isClosure =
    isClosureAuctionSubPageTitle(String(listPageTitle || '')) || String(item?.category || '').trim() === '폐업제품';
  const title = isClosure
    ? String(item?.productName || item?.name || '-').trim()
    : String(item?.name || '-').trim();
  let price = '-';
  if (isClosure) {
    const cur =
      String(item?.auctionCurrentPrice ?? '').replace(/\D/g, '') ||
      String(item?.payAmount ?? '').replace(/\D/g, '');
    price = cur ? `${Number(cur).toLocaleString('ko-KR')}원` : '-';
  } else {
    const fmt = (v: unknown) => {
      const d = String(v ?? '').replace(/\D/g, '');
      return d ? `${Number(d).toLocaleString('ko-KR')}원` : '';
    };
    const ct = item?.storeContractType || item?.storeLeaseType;
    const parts: string[] = [];
    if (ct === '매매' && item?.storeSaleAmount) parts.push(`매매 ${fmt(item.storeSaleAmount)}`);
    if (item?.storeMonthlyRent) parts.push(`월세 ${fmt(item.storeMonthlyRent)}`);
    if (item?.storeDeposit) parts.push(`보증 ${fmt(item.storeDeposit)}`);
    if (item?.storeKeyMoney != null || item?.storeKeyMoneyNegotiable) {
      const km = item?.storeKeyMoneyNegotiable ? '협의' : fmt(item?.storeKeyMoney);
      if (km) parts.push(`권리금 ${km}`);
    }
    price = parts.length ? parts.slice(0, 2).join(' · ') : '-';
  }
  const image = isClosure
    ? item?.image || item?.storeMainPhoto
    : item?.storeMainPhoto || item?.image;
  return { title, price, image: image ? String(image) : undefined };
}

export function ensureTradeRoom(params: {
  item: any;
  listPageTitle: string;
  buyerUserId: string;
  buyerDisplayName: string;
  buyerMemberNo?: string;
  sellerMemberNo?: string;
}): TradeRoomMeta {
  const { item, listPageTitle, buyerUserId, buyerDisplayName, buyerMemberNo, sellerMemberNo } = params;
  const listingId = getListingId(item);
  if (listingId == null) throw new Error('listing id missing');
  const sellerSideId = getSellerSideId(item);
  if (sellerSideId === buyerUserId) throw new Error('cannot chat with self');

  const roomKey = tradeRoomKey(listingId, buyerUserId);
  const { title, price, image } = topicFromItem(item, listPageTitle);
  const addressRaw = String(item?.address || '')
    .replace(/\s*\(내\s*위치\)\s*/gi, '')
    .trim();
  const isClosure =
    isClosureAuctionSubPageTitle(String(listPageTitle || '')) || String(item?.category || '').trim() === '폐업제품';
  const sellerDisplayName = isClosure
    ? String(item?.sellerStoreName || item?.storeName || item?.businessName || item?.name || '판매자').trim()
    : String(item?.name || '판매자').trim();

  const existing = loadTradeRoomMeta(roomKey);
  const isStoreProperty =
    listPageTitle === '부동산' ||
    listPageTitle === '매장 양도양수' ||
    listPageTitle === '상점임대' ||
    listPageTitle === '점포임대' ||
    listPageTitle === '상가임대' ||
    String(item?.category || '').trim() === '부동산' ||
    String(item?.category || '').trim() === '상점임대' ||
    String(item?.category || '').trim() === '상가임대' ||
    String(item?.category || '').includes('양도') ||
    String(item?.category || '').includes('임대');

  const rawContractType = String(item?.storeContractType || item?.storeLeaseType || '').trim();
  const contractType = rawContractType;
  const deposit = item?.storeDeposit != null && String(item.storeDeposit).trim() ? String(item.storeDeposit).trim() : undefined;
  const monthlyRent =
    item?.storeMonthlyRent != null && String(item.storeMonthlyRent).trim()
      ? String(item.storeMonthlyRent).trim()
      : undefined;
  const keyMoney =
    item?.storeKeyMoney != null && String(item.storeKeyMoney).trim() ? String(item.storeKeyMoney).trim() : undefined;
  const saleAmount =
    item?.storeSaleAmount != null && String(item.storeSaleAmount).trim() ? String(item.storeSaleAmount).trim() : undefined;
  const jeonseDeposit =
    item?.storeJeonseDeposit != null && String(item.storeJeonseDeposit).trim()
      ? String(item.storeJeonseDeposit).trim()
      : undefined;
  const managementFee =
    item?.storeManagementFee != null && String(item.storeManagementFee).trim()
      ? String(item.storeManagementFee).trim()
      : undefined;
  const gasType = item?.storeGasType != null && String(item.storeGasType).trim() ? String(item.storeGasType).trim() : undefined;
  const areaM2 = item?.storeAreaM2 != null && String(item.storeAreaM2).trim() ? String(item.storeAreaM2).trim() : undefined;
  const areaPyeong =
    item?.storeAreaPyeong != null && String(item.storeAreaPyeong).trim()
      ? String(item.storeAreaPyeong).trim()
      : undefined;
  const extraImageUrls = Array.isArray(item?.storeExtraPhotos)
    ? item.storeExtraPhotos
        .map((v: unknown) => String(v || '').trim())
        .filter((v: string) => !!v)
        .slice(0, 5)
    : [];

  const sellerNoFromItem = String(item?.authorMemberNo || item?.sellerMemberNo || item?.memberNo || '').trim();
  const resolvedBuyerNo = (buyerMemberNo || existing?.buyerMemberNo || '').trim();
  const resolvedSellerNo = (sellerMemberNo || sellerNoFromItem || existing?.sellerMemberNo || '').trim();

  const meta: TradeRoomMeta = {
    roomKey,
    listingId: String(listingId),
    buyerUserId,
    sellerSideId,
    categoryLabel:
      isClosureAuctionSubPageTitle(String(listPageTitle || '')) || String(item?.category || '').includes('폐업')
        ? '폐업제품'
        : '부동산',
    topicTitle: title,
    priceLabel: price,
    imageUrl: image,
    address: addressRaw || existing?.address,
    contractType: isStoreProperty ? contractType : existing?.contractType,
    deposit: isStoreProperty ? deposit || existing?.deposit : existing?.deposit,
    monthlyRent: isStoreProperty ? monthlyRent || existing?.monthlyRent : existing?.monthlyRent,
    keyMoney: isStoreProperty ? keyMoney || existing?.keyMoney : existing?.keyMoney,
    saleAmount: saleAmount || existing?.saleAmount,
    jeonseDeposit: jeonseDeposit || existing?.jeonseDeposit,
    managementFee: managementFee || existing?.managementFee,
    gasType: gasType || existing?.gasType,
    areaM2: areaM2 || existing?.areaM2,
    areaPyeong: areaPyeong || existing?.areaPyeong,
    extraImageUrls: extraImageUrls.length ? extraImageUrls : existing?.extraImageUrls,
    tradeReserved: !!item?.tradeReserved,
    sellerDisplayName,
    buyerDisplayName,
    ...(resolvedBuyerNo ? { buyerMemberNo: resolvedBuyerNo } : {}),
    ...(resolvedSellerNo ? { sellerMemberNo: resolvedSellerNo } : {}),
    updatedAt: new Date().toISOString(),
    lastMessagePreview: existing?.lastMessagePreview,
  };
  saveTradeRoomMeta(meta);
  addToIndex(buyerUserId, roomKey);
  addToIndex(sellerSideId, roomKey);
  addGlobalRoomKey(roomKey);
  unmarkUserLeftTradeRoom(roomKey, buyerUserId);
  scheduleSyncTradeChatRoomToServer({ roomKey: meta.roomKey, meta });
  return meta;
}

export function loadTradeMessages(roomKey: string): TradeChatMessage[] {
  try {
    let raw = localStorage.getItem(msgStorageKey(roomKey));
    if (!raw) raw = localStorage.getItem(LEGACY_MSG_PREFIX + roomKey);
    if (!raw) {
      const legacy = legacyTradeRoomKeyFromScoped(roomKey);
      if (legacy) {
        raw =
          localStorage.getItem(msgStorageKey(legacy)) ||
          localStorage.getItem(LEGACY_MSG_PREFIX + legacy);
      }
    }
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

// --- 읽음 / 미읽음 (수신 기준) ---

const READ_PREFIX = 'ilkkun_trade_read_v3_';
const CLEAR_PREFIX = 'ilkkun_trade_clear_v1_';

function readStateStorageKey(roomKey: string, userId: string) {
  const s = (x: string) => String(x || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${READ_PREFIX}${s(roomKey)}__${s(userId)}`;
}

function clearStateStorageKey(roomKey: string, userId: string) {
  const s = (x: string) => String(x || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${CLEAR_PREFIX}${s(roomKey)}__${s(userId)}`;
}

type ReadStateV3 = { lastReadMessageId: string | null };
type ClearStateV1 = { lastClearedMessageId: string | null };

function loadReadState(roomKey: string, userId: string): ReadStateV3 {
  try {
    const raw = localStorage.getItem(readStateStorageKey(roomKey, userId));
    if (!raw) return { lastReadMessageId: null };
    const p = JSON.parse(raw);
    return { lastReadMessageId: typeof p.lastReadMessageId === 'string' ? p.lastReadMessageId : null };
  } catch {
    return { lastReadMessageId: null };
  }
}

function saveReadState(roomKey: string, userId: string, lastReadMessageId: string | null) {
  try {
    localStorage.setItem(readStateStorageKey(roomKey, userId), JSON.stringify({ lastReadMessageId }));
  } catch {
    /* ignore */
  }
}

function loadClearState(roomKey: string, userId: string): ClearStateV1 {
  try {
    const raw = localStorage.getItem(clearStateStorageKey(roomKey, userId));
    if (!raw) return { lastClearedMessageId: null };
    const p = JSON.parse(raw);
    return { lastClearedMessageId: typeof p.lastClearedMessageId === 'string' ? p.lastClearedMessageId : null };
  } catch {
    return { lastClearedMessageId: null };
  }
}

function saveClearState(roomKey: string, userId: string, lastClearedMessageId: string | null) {
  try {
    localStorage.setItem(clearStateStorageKey(roomKey, userId), JSON.stringify({ lastClearedMessageId }));
  } catch {
    /* ignore */
  }
}

/** 사용자 기준: 채팅방 내용 초기화(이 시점 이전 메시지 숨김) */
export function clearTradeRoomForUser(roomKey: string, userId: string) {
  if (!userId) return;
  const msgs = loadTradeMessages(roomKey);
  const lastId = msgs.length ? msgs[msgs.length - 1].id : null;
  saveClearState(roomKey, userId, lastId);
  // 초기화는 사실상 "여기까지 본 것"과 동일
  saveReadState(roomKey, userId, lastId);
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
}

/** 사용자 기준: 초기화 커서를 반영해 메시지 로드 */
export function loadTradeMessagesForUser(roomKey: string, userId: string): TradeChatMessage[] {
  const msgs = loadTradeMessages(roomKey);
  if (!userId) return msgs;
  if (userHasLeftTradeRoom(roomKey, userId)) return [];
  const { lastClearedMessageId } = loadClearState(roomKey, userId);
  if (!lastClearedMessageId) return msgs;
  const idx = msgs.findIndex((m) => m.id === lastClearedMessageId);
  return idx >= 0 ? msgs.slice(idx + 1) : msgs;
}

/** 채팅방을 열어본 시점까지 모든 메시지 읽음 처리 */
export function markTradeRoomRead(roomKey: string, userId: string) {
  if (!userId) return;
  const msgs = loadTradeMessages(roomKey);
  const lastId = msgs.length ? msgs[msgs.length - 1].id : null;
  saveReadState(roomKey, userId, lastId);
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
}

/** 채팅방별 마지막 읽음 커서 id */
export function getTradeRoomLastReadMessageId(roomKey: string, userId: string): string | null {
  if (!userId) return null;
  if (userHasLeftTradeRoom(roomKey, userId)) return null;
  return loadReadState(roomKey, userId).lastReadMessageId;
}

/** 내가 보낸 메시지가 아닌, 아직 읽음 처리되지 않은 메시지 수 */
/** 매칭 채팅 — 발신 id·표시명 (등록자 owner:listingId 포함) */
export function resolveJobMatchOutboundFromMeta(
  meta: TradeRoomMeta | null | undefined,
  userId: string,
  ownedListingIds: string[] = [],
  fallbackName = '회원',
): { senderId: string; senderName: string } {
  const uid = String(userId || '').trim();
  if (!meta || !uid) {
    return { senderId: uid || 'user_unknown', senderName: fallbackName };
  }
  const senderId = resolveMySenderIdForRoom(meta, uid, ownedListingIds);
  const senderName =
    senderId === meta.buyerUserId
      ? meta.buyerDisplayName
      : meta.sellerDisplayName || fallbackName;
  return { senderId, senderName: String(senderName || '').trim() || fallbackName };
}

export function resolveMySenderIdForRoom(meta: TradeRoomMeta, userId: string, ownedListingIds: string[]): string {
  if (meta.buyerUserId === userId) return userId;
  if (meta.sellerSideId === userId) return userId;
  const sellerSideId = meta.sellerSideId;
  const lid = sellerSideId.startsWith('owner:') ? sellerSideId.slice(6) : '';
  const owned = new Set(ownedListingIds.map(String));
  if (lid && owned.has(lid)) return sellerSideId;
  return userId;
}

export function getUnreadCountForRoom(roomKey: string, userId: string, mySenderId: string): number {
  if (!userId || userHasLeftTradeRoom(roomKey, userId)) return 0;
  const msgs = loadTradeMessages(roomKey);
  const { lastReadMessageId } = loadReadState(roomKey, userId);
  let startIdx = 0;
  if (lastReadMessageId) {
    const idx = msgs.findIndex((m) => m.id === lastReadMessageId);
    startIdx = idx >= 0 ? idx + 1 : 0;
  }
  return msgs.slice(startIdx).filter((m) => m.senderId !== mySenderId).length;
}

export function sumUnreadTradeForMetas(metas: TradeRoomMeta[], userId: string, ownedListingIds: string[]): number {
  let t = 0;
  for (const m of metas) {
    const mySid = resolveMySenderIdForRoom(m, userId, ownedListingIds);
    t += getUnreadCountForRoom(m.roomKey, userId, mySid);
  }
  return t;
}

/** TradeChatView / MobileApp — 매물 소유 listing id 목록 */
export function collectOwnedTradeListingIds(userName: string, items: any[]): string[] {
  const norm = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
  const u = norm(userName);
  const ids = new Set<string>();
  for (const it of items) {
    const cat = String(it?.category || '');
    if (!['부동산', '상점임대', '폐업제품'].includes(cat)) continue;
    const closure = cat === '폐업제품';
    const ownerKey = closure
      ? norm(String(it.sellerStoreName || it.storeName || it.businessName || ''))
      : norm(String(it.name || ''));
    if (ownerKey && ownerKey === u) {
      const id = getListingId(it);
      if (id != null) ids.add(String(id));
    }
  }
  return [...ids];
}

/** 구인/구직/일당/아르바이트 글 소유자(표시명 기준) — 매칭 채팅방 seller owner:listing 매칭 */
export function collectOwnedJobMatchListingIds(userName: string, items: any[]): string[] {
  const norm = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
  const u = norm(userName);
  const ids = new Set<string>();
  for (const it of items) {
    if ((it as any).isMatchHistory) continue;
    const t = String(it?.type || '');
    if (t !== 'posting' && t !== 'seeker') continue;
    const ownerKey = norm(String(it?.name || ''));
    if (ownerKey && ownerKey === u) {
      const id = getListingId(it);
      if (id != null) ids.add(String(id));
    }
  }
  return [...ids];
}

export function inferJobMatchListPageTitle(originItem: any, subPageTitle?: string): string {
  const p = String(subPageTitle || '').trim();
  if (isErrandCategoryRow({ category: p })) return ERRAND_SUBPAGE_OR_LIST_CONTEXT;
  if (isErrandCategoryRow(originItem)) return ERRAND_SUBPAGE_OR_LIST_CONTEXT;
  if (['구인', '구직', '일당', '아르바이트'].includes(p)) return p;
  if (isListingDailyWage(originItem)) return '일당';
  if (isListingAlba(originItem)) return '아르바이트';
  if (String(originItem?.type || '') === 'seeker') return '구직';
  return '구인';
}

function jobMatchPriceLabel(item: any): string {
  const pay = String(item?.payAmount || '').trim();
  const pt = String(item?.payType || '').trim();
  if (pay && pay !== '-') {
    const d = pay.replace(/\D/g, '');
    const n = d ? Number(d).toLocaleString('ko-KR') : pay;
    return pt ? `${pt} ${n}원` : `${n}원`;
  }
  return pt || '-';
}

/**
 * 구인·구직·일당·아르바이트 매칭 — 제목 채팅(Trade)과 동일 로컬 방(t2_listing_b_requester).
 * buyerUserId = 매칭 신청자(최초 신청한 쪽)의 회원 id.
 */
export function ensureJobMatchTradeRoom(params: {
  originItem: any;
  listPageTitle: string;
  requesterUserId: string;
  requesterDisplayName: string;
  requesterMemberNo?: string;
  sellerMemberNo?: string;
  /** 메뉴별 방 키 접두사 — 구인/구직/… 저장소 논리 분리 */
  menuScope?: string;
}): TradeRoomMeta {
  const { originItem, listPageTitle, requesterUserId, requesterDisplayName, requesterMemberNo, sellerMemberNo, menuScope } =
    params;
  const listingIdRaw = getListingId(originItem);
  if (listingIdRaw == null) throw new Error('job match listing id missing');
  const listingId = String(listingIdRaw);
  const buyerUserId = String(requesterUserId || '').trim();
  if (!buyerUserId) throw new Error('requester user id missing');

  const sellerSideId = getSellerSideId(originItem);
  if (sellerSideId === buyerUserId) throw new Error('cannot chat with self');

  const roomKey = tradeRoomKey(listingId, buyerUserId, menuScope);
  const pageLabel = inferJobMatchListPageTitle(originItem, listPageTitle);
  const posterName = String(originItem?.name || '-').trim();
  const topicTitle =
    originItem?.type === 'seeker'
      ? `구직 · ${posterName}`
      : `구인 · ${String(originItem?.storeName || originItem?.businessName || posterName).trim()}`;
  const sellerPhoto =
    sellerSideId && !String(sellerSideId).startsWith('owner:')
      ? resolveMemberRepImageUrl(sellerSideId, UserRole.EMPLOYER)
      : '';
  const imageRaw =
    sellerPhoto ||
    originItem?.image ||
    originItem?.storeMainPhoto;
  const existing = loadTradeRoomMeta(roomKey);

  const sellerDisplayName =
    originItem?.type === 'seeker'
      ? posterName
      : String(originItem?.storeName || originItem?.businessName || posterName).trim() || posterName;

  const sellerNoFromItem = String(
    originItem?.authorMemberNo || originItem?.sellerMemberNo || originItem?.memberNo || '',
  ).trim();
  const resolvedBuyerNoJ = (requesterMemberNo || existing?.buyerMemberNo || '').trim();
  const resolvedSellerNoJ = (sellerMemberNo || sellerNoFromItem || existing?.sellerMemberNo || '').trim();

  const meta: TradeRoomMeta = {
    roomKey,
    listingId,
    buyerUserId,
    sellerSideId,
    categoryLabel: `${pageLabel} 매칭`,
    topicTitle,
    priceLabel: jobMatchPriceLabel(originItem),
    imageUrl: imageRaw ? String(imageRaw) : existing?.imageUrl,
    address: String(originItem?.address || '')
      .replace(/\s*\(내\s*위치\)\s*/gi, '')
      .trim() || existing?.address,
    tradeReserved: !!originItem?.tradeReserved,
    sellerDisplayName,
    buyerDisplayName: String(requesterDisplayName || '').trim() || '신청자',
    ...(resolvedBuyerNoJ ? { buyerMemberNo: resolvedBuyerNoJ } : {}),
    ...(resolvedSellerNoJ ? { sellerMemberNo: resolvedSellerNoJ } : {}),
    updatedAt: new Date().toISOString(),
    lastMessagePreview: existing?.lastMessagePreview,
    closedAt: null,
  };
  saveTradeRoomMeta(meta);
  addToIndex(buyerUserId, roomKey);
  addToIndex(sellerSideId, roomKey);
  addGlobalRoomKey(roomKey);
  unmarkUserLeftTradeRoom(roomKey, buyerUserId);
  scheduleSyncTradeChatRoomToServer({ roomKey: meta.roomKey, meta });
  emitTradeChatBroadcast(roomKey, { roomKey, meta });
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
  return meta;
}

/** API 등 외부 소스에서 가져온 메시지로 로컬 스레드를 통째로 갱신(다중채팅 V2 미러용) */
/** 서버에서 받은 메시지·메타를 로컬 방에 병합(상대 단말 수신용) */
export function mergeTradeRoomFromRemote(
  roomKey: string,
  remote: {
    messages?: ReadonlyArray<TradeChatMessage>;
    meta?: Partial<TradeRoomMeta> & Record<string, unknown>;
  },
): boolean {
  const rk = String(roomKey || '').trim();
  if (!rk || !isMemberTradeChatRoomKey(rk)) return false;
  let changed = false;
  const incoming = Array.isArray(remote.messages) ? remote.messages : [];
  if (incoming.length) {
    const local = loadTradeMessages(rk);
    const byId = new Map(local.map((m) => [String(m.id), m]));
    for (const m of incoming) {
      if (!m?.id) continue;
      const id = String(m.id);
      if (!byId.has(id)) {
        byId.set(id, m);
        changed = true;
      }
    }
    if (changed) {
      const merged = [...byId.values()].sort((a, b) =>
        String(a.timestamp).localeCompare(String(b.timestamp)),
      );
      try {
        localStorage.setItem(msgStorageKey(rk), JSON.stringify(merged.slice(-500)));
      } catch {
        /* quota */
      }
    }
  }
  const metaIn = remote.meta;
  if (metaIn && typeof metaIn === 'object') {
    const existing = loadTradeRoomMeta(rk);
    if (existing) {
      saveTradeRoomMeta({
        ...existing,
        ...metaIn,
        roomKey: rk,
        updatedAt: String(metaIn.updatedAt || existing.updatedAt || new Date().toISOString()),
      } as TradeRoomMeta);
      changed = true;
    } else if (metaIn.roomKey || metaIn.buyerUserId) {
      saveTradeRoomMeta({ ...metaIn, roomKey: rk } as TradeRoomMeta);
      changed = true;
    }
  }
  if (changed) {
    emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey: rk });
    emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
  }
  return changed;
}

/** API → 로컬 병합 (매칭 진행 채팅 — 상대 메시지 수신) */
export async function pullTradeChatRoomFromServer(
  roomKey: string,
  _viewerUserId: string,
): Promise<boolean> {
  const rk = String(roomKey || '').trim();
  if (!rk || !isMemberTradeChatRoomKey(rk)) return false;
  try {
    const { fetchTradeChatMemberRoom } = await import('../api/tradeChatRemoteSync');
    const remote = await fetchTradeChatMemberRoom(rk);
    return mergeTradeRoomFromRemote(rk, {
      messages: remote.messages as TradeChatMessage[],
      meta: remote.meta as Partial<TradeRoomMeta>,
    });
  } catch {
    return false;
  }
}

function tradeMessagesSnapshotEqual(
  prev: TradeChatMessage[],
  next: TradeChatMessage[],
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < next.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (!a || !b) return false;
    if (
      a.id !== b.id ||
      a.text !== b.text ||
      a.timestamp !== b.timestamp ||
      a.senderId !== b.senderId ||
      a.imageDataUrl !== b.imageDataUrl
    ) {
      return false;
    }
  }
  return true;
}

export function replaceTradeMessages(roomKey: string, messages: TradeChatMessage[]): void {
  const list = Array.isArray(messages) ? [...messages] : [];
  const prev = loadTradeMessages(roomKey);
  if (tradeMessagesSnapshotEqual(prev, list)) return;

  try {
    localStorage.setItem(msgStorageKey(roomKey), JSON.stringify(list));
  } catch {
    /* quota */
  }
  const meta = loadTradeRoomMeta(roomKey);
  const last = list.length ? list[list.length - 1] : null;
  if (meta && last) {
    const preview = last.text?.trim()
      ? last.text.trim().slice(0, 80)
      : last.imageDataUrl
        ? '[사진]'
        : meta.lastMessagePreview || '';
    saveTradeRoomMeta({
      ...meta,
      updatedAt: last.timestamp,
      lastMessagePreview: preview || meta.lastMessagePreview,
    });
  }
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
}

export function isTradeRoomChatClosed(meta: TradeRoomMeta | null | undefined): boolean {
  return Boolean(String(meta?.closedAt || '').trim());
}

export function closeJobMatchTradeRoom(roomKey: string, reason = 'match_cancelled'): void {
  const rk = String(roomKey || '').trim();
  if (!rk) return;
  const existing = loadTradeRoomMeta(rk);
  if (!existing) return;
  if (isTradeRoomChatClosed(existing)) return;
  const now = new Date().toISOString();
  saveTradeRoomMeta({
    ...existing,
    closedAt: now,
    updatedAt: now,
  });
  const next = loadTradeRoomMeta(rk);
  if (next) {
    scheduleSyncTradeChatRoomToServer({
      roomKey: rk,
      meta: { ...next, closeReason: reason },
    });
  }
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey: rk });
}

export function appendTradeMessage(
  roomKey: string,
  partial: { senderId: string; senderName: string; text: string; imageDataUrl?: string },
): TradeChatMessage {
  const text = partial.text.trim().slice(0, 500);
  let img = partial.imageDataUrl?.trim();
  if (img && img.length > 2_000_000) img = undefined;
  if (!text && !img) throw new Error('empty message');
  if (isTradeRoomChatClosed(loadTradeRoomMeta(roomKey))) {
    throw new Error('매칭이 취소되어 채팅을 보낼 수 없습니다.');
  }

  const list = loadTradeMessages(roomKey);
  const full: TradeChatMessage = {
    id: `tm_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    senderId: partial.senderId,
    senderName: partial.senderName,
    text,
    timestamp: new Date().toISOString(),
    ...(img ? { imageDataUrl: img } : {}),
  };
  list.push(full);
  localStorage.setItem(msgStorageKey(roomKey), JSON.stringify(list));

  const preview = text ? text.slice(0, 80) : img ? '[사진]' : '';
  const meta = loadTradeRoomMeta(roomKey);
  if (meta) {
    saveTradeRoomMeta({
      ...meta,
      updatedAt: full.timestamp,
      lastMessagePreview: preview,
    });
  }

  const m = loadTradeRoomMeta(roomKey);
  emitTradeChatBroadcast(roomKey, {
    roomKey,
    message: full,
    buyerUserId: m?.buyerUserId,
    sellerSideId: m?.sellerSideId,
  });
  emitEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, { roomKey });
  emitEvent(EVENT_TOPICS.TRADE_UNREAD_REFRESH);
  const metaFinal = loadTradeRoomMeta(roomKey);
  if (metaFinal) {
    scheduleSyncTradeChatRoomToServer({ roomKey, meta: metaFinal, message: full });
  }
  return full;
}

export type SubscribeTradeRoomOptions = {
  /** true — 주기적으로 GET /api/trade-chat/room 으로 상대 메시지 병합 (진행 MH 있는 메뉴만 실제 pull) */
  remotePull?: boolean;
  viewerUserId?: string;
  viewerUserName?: string;
};

export function subscribeTradeRoom(
  roomKey: string,
  onChange: () => void,
  options?: SubscribeTradeRoomOptions,
): () => void {
  const rk = String(roomKey || '').trim();
  if (!isValidTradeChatRoomKey(rk)) {
    return () => {};
  }
  const viewerUserId = String(options?.viewerUserId || '').trim();
  const viewerUserName = String(options?.viewerUserName || '').trim();
  const viewer = { authUserId: viewerUserId, userName: viewerUserName || undefined };
  const wantsRemotePull =
    !!options?.remotePull && !!viewerUserId && isMemberTradeChatRoomKey(rk);

  const shouldRemotePullNow = (): boolean => {
    if (!wantsRemotePull) return false;
    const scope = menuScopeFromTradeRoomKey(rk);
    if (scope === 'shared') return false;
    return menuScopeHasActiveProgressChat(viewer, scope);
  };

  let pullInFlight = false;

  const tick = () => {
    onChange();
    if (!shouldRemotePullNow() || pullInFlight) return;
    pullInFlight = true;
    void pullTradeChatRoomFromServer(rk, viewerUserId)
      .then((changed) => {
        if (changed) onChange();
      })
      .finally(() => {
        pullInFlight = false;
      });
  };

  const scope = menuScopeFromRoomKey(rk);
  const bcNames = [...new Set([tradeChatBcName(scope), TRADE_CHAT_BC])];
  const bcs: BroadcastChannel[] = [];
  for (const name of bcNames) {
    try {
      if (typeof BroadcastChannel === 'undefined') break;
      const bc = new BroadcastChannel(name);
      bc.onmessage = (ev: MessageEvent) => {
        if (ev?.data?.roomKey === roomKey) onChange();
      };
      bcs.push(bc);
    } catch {
      /* ignore */
    }
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === msgStorageKey(roomKey)) onChange();
  };
  const unsubCustom = subscribeToEvent(EVENT_TOPICS.TRADE_CHAT_UPDATE, (d) => {
    if (d?.roomKey === roomKey) onChange();
  });
  window.addEventListener('storage', onStorage);
  const onTradeSse = (e: Event) => {
    const d = (e as CustomEvent<{ roomKey?: string }>).detail;
    if (d?.roomKey === roomKey) tick();
  };
  window.addEventListener('ilkkun_trade_chat_sse', onTradeSse as EventListener);
  const onMessagesV2Sse = (e: Event) => {
    const d = (e as CustomEvent<{ roomKey?: string }>).detail;
    if (!d?.roomKey || d.roomKey === roomKey) onChange();
  };
  window.addEventListener('ilkkun_messages_v2_sse', onMessagesV2Sse as EventListener);
  let poll: number | null = null;
  const eventDrivenChatLive = () =>
    shouldRemotePullNow() && !shouldAllowPeriodicHttpPoll('trade-chat');
  const pollMs = wantsRemotePull ? getMobileChatPollDisconnectedMs() : getMobileListPollMs();
  const armPoll = () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      if (poll != null) {
        window.clearInterval(poll);
        poll = null;
      }
      return;
    }
    if (!shouldRemotePullNow()) {
      if (poll != null) {
        window.clearInterval(poll);
        poll = null;
      }
      return;
    }
    if (eventDrivenChatLive()) {
      if (poll != null) {
        window.clearInterval(poll);
        poll = null;
      }
      return;
    }
    if (poll != null) return;
    poll = window.setInterval(tick, pollMs);
  };
  armPoll();
  const onProgressWake = () => armPoll();
  const mhWakeEvents = [
    GUIN_MH_SYNC_EVENT,
    SEEKER_MH_SYNC_EVENT,
    DAILY_MH_SYNC_EVENT,
    ALBA_MH_SYNC_EVENT,
    RECRUIT_MH_SYNC_EVENT,
  ] as const;
  for (const ev of mhWakeEvents) {
    window.addEventListener(ev, onProgressWake);
  }
  const unsubJobsWake = subscribeToEvent(EVENT_TOPICS.JOBS_LIST_REFRESH, onProgressWake);
  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      tick();
    }
    armPoll();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis);
  }
  tick();
  return () => {
    for (const bc of bcs) {
      try {
        bc.close();
      } catch {
        /* ignore */
      }
    }
    window.removeEventListener('storage', onStorage);
    unsubCustom();
    window.removeEventListener('ilkkun_trade_chat_sse', onTradeSse as EventListener);
    window.removeEventListener('ilkkun_messages_v2_sse', onMessagesV2Sse as EventListener);
    for (const ev of mhWakeEvents) {
      window.removeEventListener(ev, onProgressWake);
    }
    unsubJobsWake();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVis);
    }
    if (poll != null) window.clearInterval(poll);
  };
}
