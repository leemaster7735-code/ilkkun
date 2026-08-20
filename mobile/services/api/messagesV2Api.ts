/**
 * 다중 메시지 V2 — 모바일 클라이언트.
 * Node 서버 `/api/v2/messages/*` 와 1:1 연결.
 *
 * 비회원/회원 모두:
 *  - 첫 진입 시 `POST /rooms` 로 방 생성(또는 기존 open 방 재사용) → `roomId`+`ownerToken` 발급
 *  - localStorage 저장: `ilkkun_messages_v2_owner__<ownerKind>__<ownerId>` = { roomId, ownerToken }
 *  - 종료된 방이면 새 메시지 보낼 때 다시 `POST /rooms` 로 새 방 발급
 */
import { getApiBaseUrl } from './apiConfig';

export type MessagesV2OwnerKind = 'guest' | 'member';
export type MessagesV2RoomStatus = 'open' | 'closed';
export type MessagesV2SenderKind = 'owner' | 'admin';

export type MessagesV2Message = {
  id: string;
  senderKind: MessagesV2SenderKind;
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
  status: MessagesV2RoomStatus;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  lastMessage:
    | {
        id: string;
        senderKind: MessagesV2SenderKind;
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

type StoredOwner = { roomId: string; ownerToken: string };

function ownerStorageKey(ownerKind: MessagesV2OwnerKind, ownerId: string): string {
  return `ilkkun_messages_v2_owner__${ownerKind}__${ownerId}`;
}

export function loadStoredOwner(ownerKind: MessagesV2OwnerKind, ownerId: string): StoredOwner | null {
  try {
    const raw = localStorage.getItem(ownerStorageKey(ownerKind, ownerId));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (v && typeof v === 'object' && typeof v.roomId === 'string' && typeof v.ownerToken === 'string') return v;
    return null;
  } catch {
    return null;
  }
}

export function saveStoredOwner(ownerKind: MessagesV2OwnerKind, ownerId: string, value: StoredOwner): void {
  try {
    localStorage.setItem(ownerStorageKey(ownerKind, ownerId), JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function clearStoredOwner(ownerKind: MessagesV2OwnerKind, ownerId: string): void {
  try {
    localStorage.removeItem(ownerStorageKey(ownerKind, ownerId));
  } catch {
    /* ignore */
  }
}

function buildHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  };
}

function summarizeFetchError(status: number, statusText: string, body: string): string {
  const trimmed = String(body || '').trim();
  // nginx 502/504/503 처럼 HTML 본문이 오면 짧은 안내로 치환
  const looksLikeHtml = trimmed.startsWith('<') || /<html/i.test(trimmed);
  if (status === 502 || status === 503 || status === 504) {
    return '서버에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (status === 410) {
    return '메시지 서비스 점검 중입니다. 새 다중채팅이 준비되면 자동으로 복구됩니다.';
  }
  if (looksLikeHtml || trimmed.length > 240) {
    return `네트워크 오류 (HTTP ${status} ${statusText}). 잠시 후 다시 시도해 주세요.`;
  }
  return `HTTP ${status} ${statusText} ${trimmed}`.trim();
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBaseUrl();
  if (!base) throw new Error('채팅 API 주소가 비어 있습니다.');
  const method = String(init?.method || 'GET').toUpperCase();
  const requestPath = method === 'GET'
    ? `${path}${path.includes('?') ? '&' : '?'}_=${Date.now()}`
    : path;
  const url = `${base}${requestPath.startsWith('/') ? '' : '/'}${requestPath}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: 'no-store',
      headers: { ...buildHeaders(), ...(init?.headers || {}) },
    });
  } catch (e) {
    if (e instanceof TypeError) {
      throw new Error('네트워크에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw e;
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(summarizeFetchError(res.status, res.statusText, text));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** 방 생성 또는 기존 open 방 재사용 */
export async function ensureMessagesV2Room(input: {
  ownerKind: MessagesV2OwnerKind;
  ownerId: string;
  ownerName: string;
  ownerTradeName?: string;
}): Promise<{ roomId: string; ownerToken: string; status: MessagesV2RoomStatus }> {
  const json = await apiFetch<{ roomId: string; ownerToken: string; status: MessagesV2RoomStatus }>(
    '/v2/messages/rooms',
    { method: 'POST', body: JSON.stringify(input) },
  );
  saveStoredOwner(input.ownerKind, input.ownerId, { roomId: json.roomId, ownerToken: json.ownerToken });
  return json;
}

export async function fetchMessagesV2Room(args: {
  roomId: string;
  ownerId: string;
  ownerToken: string;
}): Promise<MessagesV2RoomDetail> {
  const q = new URLSearchParams({ ownerId: args.ownerId, ownerToken: args.ownerToken });
  return apiFetch<MessagesV2RoomDetail>(
    `/v2/messages/rooms/${encodeURIComponent(args.roomId)}?${q.toString()}`,
    { method: 'GET' },
  );
}

export async function postOwnerMessage(args: {
  roomId: string;
  ownerId: string;
  ownerToken: string;
  text: string;
  imageDataUrl?: string;
  senderName?: string;
}): Promise<{ ok: boolean; message: MessagesV2Message }> {
  return apiFetch(`/v2/messages/rooms/${encodeURIComponent(args.roomId)}/owner-messages`, {
    method: 'POST',
    body: JSON.stringify({
      ownerId: args.ownerId,
      ownerToken: args.ownerToken,
      text: args.text,
      imageDataUrl: args.imageDataUrl,
      senderName: args.senderName,
    }),
  });
}

/** 입력 중 표시 — 오너(회원) */
export async function postOwnerTyping(args: {
  roomId: string;
  ownerId: string;
  ownerToken: string;
  active: boolean;
}): Promise<void> {
  await apiFetch(`/v2/messages/rooms/${encodeURIComponent(args.roomId)}/typing`, {
    method: 'POST',
    body: JSON.stringify({
      ownerId: args.ownerId,
      ownerToken: args.ownerToken,
      active: args.active,
    }),
  });
}

export async function leaveMessagesV2Room(args: {
  roomId: string;
  ownerId: string;
  ownerToken: string;
}): Promise<void> {
  await apiFetch(`/v2/messages/rooms/${encodeURIComponent(args.roomId)}/leave`, {
    method: 'POST',
    body: JSON.stringify({ ownerId: args.ownerId, ownerToken: args.ownerToken }),
  });
}
