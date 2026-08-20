/**
 * 거래/매칭 1:1 채팅 — Node `POST /api/trade-chat/sync`, `GET /api/trade-chat/room`
 * PC 관리자 다중채팅상담과 동일 데이터: `GET /api/admin/trade-chats`, `GET /api/admin/trade-chats/:roomKey`
 */
import { ENDPOINTS } from './endpoints';
import { getApiBaseUrl } from './apiConfig';
import { getStoredAccessToken } from './authToken';
import { httpClient } from './httpClient';

function buildTradeChatSyncUrls(): string[] {
  const base = getApiBaseUrl();
  const primary = base ? `${base.replace(/\/$/, '')}/trade-chat/sync` : '';
  const devFallback = 'http://127.0.0.1:8888/api/trade-chat/sync';
  const out: string[] = [];
  if (primary) out.push(primary);
  /** Vite preview·정적 호스팅 등에서 /api 라우트가 없을 때 로컬 Node로 재시도 (CORS: server index.mjs 가 origin 허용) */
  if (import.meta.env.DEV && primary !== devFallback && !primary.includes('127.0.0.1:8888')) {
    out.push(devFallback);
  }
  return [...new Set(out)];
}

function isHtmlNoRoute(body: string): boolean {
  const s = String(body || '').trim();
  return s.startsWith('<!') || /Cannot POST/i.test(s);
}

/** 회원↔회원 매칭·거래 1:1 (메뉴 스코프 `guin_t2_*` 포함) */
export const TRADE_CHAT_MEMBER_ROOM_KEY_RE =
  /^(?:(?:guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_)?t2_.+_b_.+$/;

/** 운영관리자 상담 — `/api/v2/messages` 전용 (trade-chat pull/sync 대상 아님) */
export const TRADE_CHAT_ADMIN_CONSULT_ROOM_KEY_RE =
  /^pc-admin-member(?:-adinq)?__.+$/;

/** @deprecated — 하위 호환: member + admin 키 모두 true */
export const TRADE_CHAT_API_ROOM_KEY_RE = new RegExp(
  `${TRADE_CHAT_MEMBER_ROOM_KEY_RE.source.slice(1, -1)}|${TRADE_CHAT_ADMIN_CONSULT_ROOM_KEY_RE.source.slice(1, -1)}|t2_admin-support_b_.*`,
);

export function isMemberTradeChatRoomKey(roomKey: string): boolean {
  const rk = String(roomKey || '').trim();
  if (!rk) return false;
  if (
    isAdminConsultTradeRoomKey(rk) ||
    /^t2_admin-support_b_/.test(rk) ||
    /^mobile-site-inbox__/.test(rk)
  ) {
    return false;
  }
  return TRADE_CHAT_MEMBER_ROOM_KEY_RE.test(rk);
}

export function isAdminConsultTradeRoomKey(roomKey: string): boolean {
  const rk = String(roomKey || '').trim();
  if (!rk) return false;
  return TRADE_CHAT_ADMIN_CONSULT_ROOM_KEY_RE.test(rk);
}

export function isValidTradeChatRoomKey(roomKey: string): boolean {
  const rk = String(roomKey || '').trim();
  if (!rk) return false;
  return (
    isMemberTradeChatRoomKey(rk) ||
    isAdminConsultTradeRoomKey(rk) ||
    /^t2_admin-support_b_/.test(rk)
  );
}

export async function syncTradeChatRoomToServer(payload: {
  roomKey: string;
  meta: unknown;
  message?: unknown;
  like?: { messageId: string; delta?: number };
}): Promise<void> {
  const roomKey = String(payload?.roomKey || '').trim();
  if (!isMemberTradeChatRoomKey(roomKey)) return;
  const urls = buildTradeChatSyncUrls();
  if (!urls.length) {
    throw new Error(
      '채팅 API 주소가 비어 있습니다. APK는 VITE_CONFIG_API_BASE_URL(…/api) 빌드 또는 앱에서 localStorage ilkkun_api_base 를 설정하세요.',
    );
  }
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const body = JSON.stringify(payload);
  let lastErr: string | null = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body,
      });
      const t = await res.text().catch(() => '');
      if (res.ok) return;
      if ((res.status === 404 || res.status === 405) && isHtmlNoRoute(t) && urls.length > 1 && url === urls[0]) {
        lastErr = t;
        continue;
      }
      throw new Error(
        isHtmlNoRoute(t)
          ? `채팅 서버에 연결되지 않았습니다. PC에서 Node 서버를 실행해 주세요.\n(예: npm run server 또는 port 8888)\n${t.slice(0, 120)}…`
          : t || `HTTP ${res.status}`,
      );
    } catch (e) {
      if (e instanceof TypeError && urls.length > 1 && url === urls[0]) {
        lastErr = e.message;
        continue;
      }
      throw e instanceof Error ? e : new Error(String(e));
    }
  }
  throw new Error(
    lastErr
      ? `채팅 동기화 실패: ${lastErr.slice(0, 200)}`
      : '채팅 동기화에 실패했습니다. API 서버(포트 8888)가 켜져 있는지 확인해 주세요.',
  );
}

export type TradeChatRemoteMessage = {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  imageDataUrl?: string;
};

/** 로그인 회원 — 매칭(t2_*)·거래 채팅방 메시지·메타 (상대 단말과 동기화) */
export async function fetchTradeChatMemberRoom(
  roomKey: string,
  signal?: AbortSignal,
): Promise<{ messages: TradeChatRemoteMessage[]; meta: Record<string, unknown> }> {
  roomKey = String(roomKey || '').trim();
  if (!isMemberTradeChatRoomKey(roomKey)) {
    return { messages: [], meta: {} };
  }
  const q = new URLSearchParams({ roomKey });
  const path = `${ENDPOINTS.TRADE_CHAT.ROOM}?${q.toString()}`;
  try {
    const data = (await httpClient(path, { method: 'GET', signal })) as {
      messages?: TradeChatRemoteMessage[];
      meta?: Record<string, unknown>;
    };
    return {
      messages: Array.isArray(data?.messages) ? data.messages : [],
      meta: data?.meta && typeof data.meta === 'object' ? data.meta : {},
    };
  } catch {
    const base = getApiBaseUrl();
    if (!base) return { messages: [], meta: {} };
    const token = getStoredAccessToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base.replace(/\/$/, '')}${path}`, { method: 'GET', headers, signal });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(t || `HTTP ${res.status}`);
    }
    return (await res.json()) as { messages: TradeChatRemoteMessage[]; meta: Record<string, unknown> };
  }
}
