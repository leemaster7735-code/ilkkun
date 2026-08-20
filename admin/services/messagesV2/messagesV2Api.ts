/**
 * 다중 채팅 V2 — PC 관리자 클라이언트.
 * Node `mobile/server/messagesV2Api.mjs` 와 1:1 연결.
 *
 * 베이스 URL/토큰: 기존 memberSignupApi 와 동일 정책.
 */
import { getMemberAdminApiBase, isMemberSignupApiEnabled } from '../admin/memberSignupApi';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';

/** 관리자 표시명 — 운영관리자 */
export const ADMIN_DISPLAY_NAME = '운영관리자';

export type MessagesV2Sender = 'owner' | 'admin';
export type MessagesV2OwnerKind = 'guest' | 'member';
export type MessagesV2RoomStatus = 'open' | 'closed';

export type MessagesV2Message = {
  id: string;
  senderKind: MessagesV2Sender;
  senderName: string;
  text: string;
  imageDataUrl?: string;
  timestamp: string;
};

export type MessagesV2RoomSummary = {
  id: string;
  ownerKind: MessagesV2OwnerKind;
  ownerId: string;
  ownerName: string;
  ownerTradeName?: string;
  ownerPhotoUrl?: string;
  status: MessagesV2RoomStatus;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  lastMessage:
    | {
        id: string;
        senderKind: MessagesV2Sender;
        senderName: string;
        text: string;
        hasImage: boolean;
        timestamp: string;
      }
    | null;
  messageCount: number;
  unreadForAdmin: number;
};

export type MessagesV2RoomDetail = {
  room: MessagesV2RoomSummary;
  messages: MessagesV2Message[];
  typing?: { owner: boolean; admin: boolean };
};

export type MessagesV2Summary = {
  unread: number;
  openCount: number;
  total: number;
  lastUpdatedAt: string;
};

export type MessagesV2MemberHit = {
  memberId: string;
  name: string;
  tradeName?: string;
  phone?: string;
  role?: string;
};

export function isMessagesV2Enabled(): boolean {
  return isMemberSignupApiEnabled();
}

function buildHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  };
  mergeNodeAdminAuthHeaders(headers);
  return headers;
}

function summarizeFetchError(status: number, statusText: string, body: string): string {
  const trimmed = String(body || '').trim();
  const looksLikeHtml = trimmed.startsWith('<') || /<html/i.test(trimmed);
  if (status === 502 || status === 503 || status === 504) {
    return '서버에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (status === 410) {
    return '메시지 서비스 점검 중입니다.';
  }
  if (looksLikeHtml || trimmed.length > 240) {
    return `네트워크 오류 (HTTP ${status} ${statusText})`;
  }
  return `HTTP ${status} ${statusText} ${trimmed}`.trim();
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getMemberAdminApiBase();
  const sameOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? String(window.location.origin).replace(/\/$/, '')
      : '';
  const bases = [base];
  if (sameOrigin && sameOrigin !== base) bases.push(sameOrigin);

  // GET 캐시 방지
  const method = String(init?.method || 'GET').toUpperCase();
  const requestPath =
    method === 'GET' ? `${path}${path.includes('?') ? '&' : '?'}_=${Date.now()}` : path;

  let lastErr: Error | null = null;
  for (const b of bases) {
    const url = `${b}${requestPath.startsWith('/') ? '' : '/'}${requestPath}`;
    try {
      const res = await fetch(url, {
        ...init,
        cache: 'no-store',
        headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(summarizeFetchError(res.status, res.statusText, text));
      }
      if (res.status === 204) return undefined as T;
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof TypeError) {
        lastErr = new Error('네트워크에 연결할 수 없습니다.');
      } else {
        lastErr = e instanceof Error ? e : new Error(String(e));
      }
      continue;
    }
  }
  throw lastErr ?? new Error('messages-v2 API 요청 실패');
}

export async function listMessagesV2Rooms(signal?: AbortSignal): Promise<MessagesV2RoomSummary[]> {
  if (!isMessagesV2Enabled()) return [];
  const json = await adminFetch<{ items?: MessagesV2RoomSummary[] }>(`/api/v2/messages/rooms`, {
    method: 'GET',
    signal,
  });
  return Array.isArray(json.items) ? json.items : [];
}

export async function fetchMessagesV2Summary(signal?: AbortSignal): Promise<MessagesV2Summary> {
  if (!isMessagesV2Enabled()) return { unread: 0, openCount: 0, total: 0, lastUpdatedAt: '' };
  return adminFetch<MessagesV2Summary>(`/api/v2/messages/summary`, { method: 'GET', signal });
}

export async function fetchMessagesV2Room(
  roomId: string,
  signal?: AbortSignal,
): Promise<MessagesV2RoomDetail> {
  return adminFetch<MessagesV2RoomDetail>(
    `/api/v2/messages/rooms/${encodeURIComponent(roomId)}`,
    { method: 'GET', signal },
  );
}

export async function postMessagesV2AdminMessage(
  roomId: string,
  payload: { text: string; imageDataUrl?: string; senderName?: string },
  signal?: AbortSignal,
): Promise<{ ok: boolean; message: MessagesV2Message }> {
  return adminFetch(`/api/v2/messages/rooms/${encodeURIComponent(roomId)}/admin-messages`, {
    method: 'POST',
    signal,
    body: JSON.stringify({ ...payload, senderName: payload.senderName || ADMIN_DISPLAY_NAME }),
  });
}

export async function postMessagesV2Typing(
  roomId: string,
  payload: { active: boolean },
  signal?: AbortSignal,
): Promise<void> {
  await adminFetch(`/api/v2/messages/rooms/${encodeURIComponent(roomId)}/typing`, {
    method: 'POST',
    signal,
    body: JSON.stringify({ active: payload.active }),
  });
}

export async function closeMessagesV2Room(
  roomId: string,
  payload: { farewell?: string; senderName?: string } = {},
  signal?: AbortSignal,
): Promise<{ ok: boolean; room: MessagesV2RoomSummary }> {
  return adminFetch(`/api/v2/messages/rooms/${encodeURIComponent(roomId)}/close`, {
    method: 'POST',
    signal,
    body: JSON.stringify({ ...payload, senderName: payload.senderName || ADMIN_DISPLAY_NAME }),
  });
}

export async function deleteMessagesV2Room(roomId: string, signal?: AbortSignal): Promise<void> {
  await adminFetch(`/api/v2/messages/rooms/${encodeURIComponent(roomId)}`, {
    method: 'DELETE',
    signal,
  });
}

export async function adminStartMessagesV2Room(
  payload: { memberId: string; memberName: string; tradeName?: string },
  signal?: AbortSignal,
): Promise<{ roomId: string; room: MessagesV2RoomSummary }> {
  return adminFetch(`/api/v2/messages/admin-start`, {
    method: 'POST',
    signal,
    body: JSON.stringify(payload),
  });
}

export async function searchMembersForMessagesV2(
  query: string,
  signal?: AbortSignal,
): Promise<MessagesV2MemberHit[]> {
  const q = String(query || '').trim();
  if (!q) return [];
  const json = await adminFetch<{ items?: MessagesV2MemberHit[] }>(
    `/api/v2/messages/members/search?q=${encodeURIComponent(q)}`,
    { method: 'GET', signal },
  );
  return Array.isArray(json.items) ? json.items : [];
}
