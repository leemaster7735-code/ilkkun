/**
 * 거래/매칭 1:1 채팅 — PC 관리자 채팅정보
 *
 * Node `mobile/server/index.mjs`:
 * - GET  /api/admin/trade-chats?from=YYYY-MM-DD&to=YYYY-MM-DD
 * - GET  /api/admin/trade-chats/:roomKey
 * - POST /api/admin/trade-chats/:roomKey/messages  (관리자 답장 → 모바일 동기화)
 *
 * 인증: memberSignupApi 와 동일 Bearer (`VITE_ADMIN_API_BEARER` 등)
 */
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from './memberSignupApi';

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

function withNoCacheQuery(path: string, init?: RequestInit): string {
  const method = String(init?.method || 'GET').toUpperCase();
  if (method !== 'GET') return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}_=${Date.now()}`;
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const configured = getMemberAdminApiBase();
  const bases = [configured];
  if (typeof window !== 'undefined' && window.location?.origin) {
    const sameOrigin = String(window.location.origin).trim().replace(/\/$/, '');
    if (sameOrigin && !bases.includes(sameOrigin)) bases.push(sameOrigin);
  }

  let lastErr: Error | null = null;
  const requestPath = withNoCacheQuery(path, init);
  for (const base of bases) {
    const url = `${base}${requestPath.startsWith('/') ? '' : '/'}${requestPath}`;
    try {
      const res = await fetch(url, {
        ...init,
        cache: 'no-store',
        headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
      }
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
      // 401/403 은 같은 인증 정책일 가능성이 높지만, 도메인 분기 이슈를 고려해 다음 base 한 번 더 시도
      continue;
    }
  }
  throw lastErr ?? new Error('관리자 API 요청에 실패했습니다.');
}

export type AdminTradeChatListItem = {
  roomKey: string;
  listingId: string;
  partyAName: string;
  partyAId: string;
  partyAMemberNo?: string;
  partyBName: string;
  partyBId: string;
  partyBMemberNo?: string;
  topicTitle: string;
  categoryLabel: string;
  lastChatAt: string;
  messageCount: number;
  commentCount: number;
  likeCount: number;
};

export type AdminTradeChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  imageDataUrl?: string;
};

export type AdminTradeChatDetail = {
  summary: AdminTradeChatListItem;
  meta: Record<string, unknown>;
  messages: AdminTradeChatMessage[];
  likes: Record<string, number>;
};

export function isTradeChatAdminApiEnabled(): boolean {
  return isMemberSignupApiEnabled();
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function asString(v: unknown, fallback = ''): string {
  if (v === null || v === undefined) return fallback;
  return String(v);
}

function asNumber(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function pick(o: Record<string, unknown>, keys: string[], fallback?: unknown): unknown {
  for (const k of keys) {
    if (k in o && o[k] !== undefined && o[k] !== null) return o[k];
  }
  return fallback;
}

function normalizeListItem(row: unknown): AdminTradeChatListItem {
  const o = asRecord(row);
  return {
    roomKey: asString(pick(o, ['roomKey', 'room_key', 'roomId', 'room_id', 'id'])),
    listingId: asString(pick(o, ['listingId', 'listing_id', 'postId', 'post_id'])),
    partyAName: asString(pick(o, ['partyAName', 'party_a_name', 'buyerName', 'requesterName']), '회원A'),
    partyAId: asString(pick(o, ['partyAId', 'party_a_id', 'buyerId', 'requesterId'])),
    partyAMemberNo: asString(pick(o, ['partyAMemberNo', 'party_a_member_no', 'partyAMemberNumber']) || '') || undefined,
    partyBName: asString(pick(o, ['partyBName', 'party_b_name', 'sellerName', 'ownerName']), '회원B'),
    partyBId: asString(pick(o, ['partyBId', 'party_b_id', 'sellerId', 'ownerId'])),
    partyBMemberNo: asString(pick(o, ['partyBMemberNo', 'party_b_member_no', 'partyBMemberNumber']) || '') || undefined,
    topicTitle: asString(pick(o, ['topicTitle', 'topic_title', 'title', 'subject']), '(제목 없음)'),
    categoryLabel: asString(pick(o, ['categoryLabel', 'category_label', 'category']), '기타'),
    lastChatAt: asString(pick(o, ['lastChatAt', 'last_chat_at', 'updatedAt', 'updated_at', 'lastMessageAt']), ''),
    messageCount: asNumber(pick(o, ['messageCount', 'message_count', 'messagesCount', 'messages_count']), 0),
    commentCount: asNumber(pick(o, ['commentCount', 'comment_count', 'replyCount', 'reply_count']), 0),
    likeCount: asNumber(pick(o, ['likeCount', 'like_count', 'likesCount', 'likes_count']), 0),
  };
}

function normalizeMessage(row: unknown): AdminTradeChatMessage {
  const o = asRecord(row);
  return {
    id: asString(pick(o, ['id', 'messageId', 'message_id']), `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
    senderId: asString(pick(o, ['senderId', 'sender_id', 'authorId', 'author_id']), ''),
    senderName: asString(pick(o, ['senderName', 'sender_name', 'authorName', 'author_name']), '사용자'),
    text: asString(pick(o, ['text', 'message', 'body']), ''),
    timestamp: asString(pick(o, ['timestamp', 'createdAt', 'created_at', 'sentAt']), ''),
    imageDataUrl: asString(pick(o, ['imageDataUrl', 'image_data_url', 'image']), '') || undefined,
  };
}

export async function fetchTradeChatsForAdmin(
  fromYmd: string,
  toYmd: string,
  signal?: AbortSignal,
): Promise<AdminTradeChatListItem[]> {
  const q = new URLSearchParams();
  if (fromYmd) q.set('from', fromYmd);
  if (toYmd) q.set('to', toYmd);
  const data = await adminFetch<unknown>(`/api/admin/trade-chats?${q.toString()}`, { signal });
  const root = asRecord(data);
  const rawList = asArray(
    Array.isArray(data)
      ? data
      : pick(root, ['items', 'rows', 'rooms', 'data', 'results', 'chats'], []),
  );
  return rawList.map(normalizeListItem).filter((r) => !!r.roomKey);
}

export async function fetchTradeChatAdminDetail(
  roomKey: string,
  signal?: AbortSignal,
): Promise<AdminTradeChatDetail | null> {
  const key = String(roomKey || '').trim();
  if (!key) return null;
  const data = await adminFetch<unknown>(`/api/admin/trade-chats/${encodeURIComponent(key)}`, { signal });
  const root = asRecord(data);
  if (!Object.keys(root).length && !Array.isArray(data)) return null;

  const rawSummary = asRecord(pick(root, ['summary', 'room', 'item', 'data'], root));
  const messagesRaw = asArray(pick(root, ['messages', 'items', 'rows', 'chatMessages'], []));
  const likesRaw = asRecord(pick(root, ['likes', 'likeMap', 'like_map'], {}));

  const summary = normalizeListItem({ ...rawSummary, roomKey: key });
  const messages = messagesRaw.map(normalizeMessage);
  const likes: Record<string, number> = {};
  for (const [k, v] of Object.entries(likesRaw)) likes[k] = asNumber(v, 0);

  return {
    summary,
    meta: asRecord(pick(root, ['meta', 'metadata'], {})),
    messages,
    likes,
  };
}

/**
 * 채팅정보 상세에서 관리자 답장 — Node `POST /api/admin/trade-chats/:roomKey/messages`
 * (모바일 `GET /api/trade-chat/public-room` 과 동일 저장소)
 */
export async function postTradeChatAdminMessage(
  roomKey: string,
  payload: { text: string; imageDataUrl?: string; senderId?: string; senderName?: string; isAi?: boolean },
  signal?: AbortSignal,
): Promise<{ ok?: boolean; message?: AdminTradeChatMessage }> {
  const key = String(roomKey || '').trim();
  if (!key) throw new Error('roomKey가 비어 있습니다.');
  const data = await adminFetch<unknown>(`/api/admin/trade-chats/${encodeURIComponent(key)}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
    signal,
  });
  const root = asRecord(data);
  const messageRaw = asRecord(pick(root, ['message', 'item', 'data'], {}));
  return {
    ok: Boolean(pick(root, ['ok', 'success'], true)),
    message: Object.keys(messageRaw).length ? normalizeMessage(messageRaw) : undefined,
  };
}

/** 채팅정보/다중채팅 목록에서 방 삭제(대화 전체 삭제) */
export async function deleteTradeChatAdminRoom(roomKey: string, signal?: AbortSignal): Promise<void> {
  const key = String(roomKey || '').trim();
  if (!key) return;
  await adminFetch<unknown>(`/api/admin/trade-chats/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    signal,
  });
}
