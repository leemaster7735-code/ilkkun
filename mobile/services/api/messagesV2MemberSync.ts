/**
 * 회원 ↔ 운영관리자 상담(messages_v2) — 서버 방 → Trade 로컬 미러 동기화.
 * TradeChatView 폴링·SSE(`messages_v2_update`)·백그라운드 감시가 공유.
 */
import {
  adminSupportTradeRoomKey,
  ensureAdminSupportTradeRoom,
  loadTradeMessagesForUser,
  loadTradeRoomMeta,
  replaceTradeMessages,
  type TradeChatMessage,
} from '../menuIsolation/aggregateMenuTradeChat';
import { resolveEffectiveLoginId } from '../auth/sessionProfile';
import {
  clearStoredOwner,
  fetchMessagesV2Room,
  loadStoredOwner,
} from './messagesV2Api';

export const AD_INQUIRY_OWNER_CTX_KEY = 'ilkkun_ad_inquiry_owner_ctx';

/** messages_v2 ownerId — 로그인 ID 우선, 레거시 stored 키 폴백 */
export function resolveMemberV2OwnerId(userId: string): string {
  const uid = String(userId || '').trim();
  if (!uid) return '';
  const loginId = resolveEffectiveLoginId(uid) || uid;
  if (loadStoredOwner('member', loginId)) return loginId;
  if (uid !== loginId && loadStoredOwner('member', uid)) return uid;
  return loginId;
}

export function resolveAdInquiryV2Owner(
  userId: string,
  fallbackName = '회원',
): { ownerId: string; ownerName: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AD_INQUIRY_OWNER_CTX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ownerId?: string; ownerName?: string } | null;
    const ctxOwnerId = String(parsed?.ownerId || '').trim();
    if (!ctxOwnerId.startsWith('adinq_')) return null;
    return {
      ownerId: ctxOwnerId,
      ownerName: String(parsed?.ownerName || '').trim() || fallbackName,
    };
  } catch {
    return null;
  }
}

type PullV2MirrorResult = {
  mapped: TradeChatMessage[];
  status: 'open' | 'closed' | 'lost';
  typing?: { owner: boolean; admin: boolean };
  prevIds: Set<string>;
};

const PULL_MIN_INTERVAL_MS = 2800;
const inflightPullByOwner = new Map<string, Promise<PullV2MirrorResult>>();
const lastPullAtByOwner = new Map<string, number>();

function localMirrorPullResult(
  roomKey: string,
  tradeUserId: string,
): PullV2MirrorResult {
  const prevIds = new Set(loadTradeMessagesForUser(roomKey, tradeUserId).map((m) => m.id));
  const mapped = loadTradeMessagesForUser(roomKey, tradeUserId);
  const meta = loadTradeRoomMeta(roomKey);
  return {
    mapped,
    status: meta ? 'open' : 'lost',
    typing: { owner: false, admin: false },
    prevIds,
  };
}

async function pullV2RoomToTradeMirror(
  roomKey: string,
  v2OwnerId: string,
  tradeUserId: string,
): Promise<PullV2MirrorResult> {
  const prevIds = new Set(loadTradeMessagesForUser(roomKey, tradeUserId).map((m) => m.id));
  const stored = loadStoredOwner('member', v2OwnerId);
  if (!stored) {
    return { mapped: [], status: 'lost', prevIds };
  }

  const inflightKey = `${v2OwnerId}:${stored.roomId}`;
  const inflight = inflightPullByOwner.get(inflightKey);
  if (inflight) return inflight;

  const now = Date.now();
  const lastAt = lastPullAtByOwner.get(inflightKey) ?? 0;
  if (now - lastAt < PULL_MIN_INTERVAL_MS) {
    return localMirrorPullResult(roomKey, tradeUserId);
  }

  const promise = (async (): Promise<PullV2MirrorResult> => {
    try {
      const d = await fetchMessagesV2Room({
        roomId: stored.roomId,
        ownerId: v2OwnerId,
        ownerToken: stored.ownerToken,
      });
      lastPullAtByOwner.set(inflightKey, Date.now());
      const mapped = mapV2MessagesToTrade(d.messages, tradeUserId);
      const isOpen = d.room.status === 'open';
      if (!isOpen) {
        clearStoredOwner('member', v2OwnerId);
      }
      return {
        mapped,
        status: isOpen ? 'open' : 'closed',
        typing: d.typing ?? { owner: false, admin: false },
        prevIds,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg.includes('404')) {
        clearStoredOwner('member', v2OwnerId);
        return { mapped: [], status: 'lost', prevIds };
      }
      throw e;
    } finally {
      inflightPullByOwner.delete(inflightKey);
    }
  })();

  inflightPullByOwner.set(inflightKey, promise);
  return promise;
}

export function mapV2MessagesToTrade(
  messages:
    | Array<{
        id: string;
        senderKind: string;
        senderName: string;
        text: string;
        imageDataUrl?: string;
        timestamp: string;
      }>
    | undefined,
  userId: string,
): TradeChatMessage[] {
  return (messages || []).map((m) => ({
    id: m.id,
    senderId: m.senderKind === 'owner' ? userId : 'admin_inbox',
    senderName: m.senderName,
    text: m.text || '',
    timestamp: m.timestamp,
    ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
  }));
}

export type SyncAdminConsultResult = {
  changed: boolean;
  roomKey: string;
  messages: TradeChatMessage[];
  status: 'open' | 'closed' | 'lost' | 'skip';
  typing?: { owner: boolean; admin: boolean };
  /** 이번 sync 에서 새로 들어온 관리자(상대) 메시지 id */
  newAdminMessageIds: string[];
};

/**
 * 로그인 회원의 운영관리자 상담 방을 messages_v2 에서 pull 해 로컬 Trade 미러에 반영.
 */
export async function syncMemberAdminConsultFromV2(
  userId: string,
  opts?: { buyerDisplayName?: string; ensureMeta?: boolean },
): Promise<SyncAdminConsultResult> {
  const uid = String(userId || '').trim();
  const empty: SyncAdminConsultResult = {
    changed: false,
    roomKey: '',
    messages: [],
    status: 'skip',
    newAdminMessageIds: [],
  };
  if (!uid) return empty;

  const adminOwnerId = resolveMemberV2OwnerId(uid);
  const roomKey = adminSupportTradeRoomKey(uid);

  if (opts?.ensureMeta && !loadTradeRoomMeta(roomKey)) {
    ensureAdminSupportTradeRoom({
      buyerUserId: uid,
      buyerDisplayName: opts.buyerDisplayName || uid,
    });
  }

  const pulled = await pullV2RoomToTradeMirror(roomKey, adminOwnerId, uid);
  if (pulled.status === 'lost') {
    return { ...empty, roomKey, status: 'lost' };
  }

  const newAdminMessageIds = pulled.mapped
    .filter((m) => m.senderId === 'admin_inbox' && !pulled.prevIds.has(m.id))
    .map((m) => m.id);

  const changed =
    pulled.mapped.length !== pulled.prevIds.size ||
    pulled.mapped.some((m) => !pulled.prevIds.has(m.id)) ||
    newAdminMessageIds.length > 0;

  replaceTradeMessages(roomKey, pulled.mapped);

  return {
    changed,
    roomKey,
    messages: loadTradeMessagesForUser(roomKey, uid),
    status: pulled.status,
    typing: pulled.typing,
    newAdminMessageIds,
  };
}

/**
 * 광고문의(messages_v2 ownerId=adinq_*) → Trade 로컬 미러 — 채팅 탭 「광고문의다중채팅상담」 목록용.
 */
export async function syncMemberAdInquiryConsultFromV2(
  userId: string,
  opts?: { buyerDisplayName?: string; ensureMeta?: boolean },
): Promise<SyncAdminConsultResult> {
  const uid = String(userId || '').trim();
  const empty: SyncAdminConsultResult = {
    changed: false,
    roomKey: '',
    messages: [],
    status: 'skip',
    newAdminMessageIds: [],
  };
  if (!uid) return empty;

  const ctx = resolveAdInquiryV2Owner(uid, opts?.buyerDisplayName || uid);
  if (!ctx) return empty;

  const roomKey = adminSupportTradeRoomKey(uid, 'adInquiry');
  if (opts?.ensureMeta && !loadTradeRoomMeta(roomKey)) {
    ensureAdminSupportTradeRoom({
      buyerUserId: uid,
      buyerDisplayName: opts.buyerDisplayName || uid,
      kind: 'adInquiry',
    });
  }

  const pulled = await pullV2RoomToTradeMirror(roomKey, ctx.ownerId, uid);
  if (pulled.status === 'lost') {
    return { ...empty, roomKey, status: 'lost' };
  }

  const newAdminMessageIds = pulled.mapped
    .filter((m) => m.senderId === 'admin_inbox' && !pulled.prevIds.has(m.id))
    .map((m) => m.id);

  const changed =
    pulled.mapped.length !== pulled.prevIds.size ||
    pulled.mapped.some((m) => !pulled.prevIds.has(m.id)) ||
    newAdminMessageIds.length > 0;

  replaceTradeMessages(roomKey, pulled.mapped);

  return {
    changed,
    roomKey,
    messages: loadTradeMessagesForUser(roomKey, uid),
    status: pulled.status,
    typing: pulled.typing,
    newAdminMessageIds,
  };
}
