/**
 * 통합 채팅 UI — categoryLabel 로 메뉴별 ChatPayload 빌더에 위임.
 * recruitMatchChatPayload 직접 사용 금지.
 */
import {
  buildGuinChatOpenPayload,
  buildGuinChatOpenPayloadFromTradeRoom,
  resolveMatchChatBarProfiles,
} from '../guin/guinChatPayload';
import {
  buildGujikChatOpenPayload,
  buildGujikChatOpenPayloadFromTradeRoom,
} from '../gujik/gujikChatPayload';
import {
  buildDailyChatOpenPayload,
  buildDailyChatOpenPayloadFromTradeRoom,
} from '../daily/dailyChatPayload';
import {
  buildAlbaChatOpenPayload,
  buildAlbaChatOpenPayloadFromTradeRoom,
} from '../alba/albaChatPayload';
import {
  buildErrandChatOpenPayloadFromTradeRoom,
} from '../errand/errandChatPayload';
import type { TradeRoomMeta } from '../chat/tradeChatStore';
import { resolveMenuChatStoreForPage } from './resolveMenuChatStoreForPage';

export { resolveMatchChatBarProfiles };

export type MenuChatOpenPayloadParams = {
  meta: TradeRoomMeta;
  userName: string;
  authUserId?: string;
  userRole?: string;
};

function pageFromMeta(meta: TradeRoomMeta): string {
  const label = String(meta.categoryLabel || meta.listPageTitle || meta.pageTitle || '')
    .replace(/\s*매칭\s*$/, '')
    .trim();
  return label;
}

/** 메뉴별 payload (구인·구직·일당·아르바이트). 그 외는 null → 호출측 폴백 */
export function resolveMenuChatOpenPayloadFromTradeRoom(
  params: MenuChatOpenPayloadParams,
): ReturnType<typeof buildGuinChatOpenPayloadFromTradeRoom> {
  const page = pageFromMeta(params.meta);
  if (page === '구인' || page.includes('구인')) {
    return buildGuinChatOpenPayloadFromTradeRoom(params);
  }
  if (page === '구직' || page.includes('구직')) {
    return buildGujikChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  }
  if (page === '일당' || page.includes('일당')) {
    return buildDailyChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  }
  if (page === '아르바이트' || page.includes('아르바이트')) {
    return buildAlbaChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  }
  if (page.includes('심부름')) {
    const errandPayload = buildErrandChatOpenPayloadFromTradeRoom(params);
    if (errandPayload) return errandPayload as ReturnType<typeof buildGuinChatOpenPayloadFromTradeRoom>;
  }
  /** 경매·승계·임대 — 구인 payload 빌더와 동일 형태(메타 기반) */
  return buildGuinChatOpenPayloadFromTradeRoom(params);
}

/** pageTitle 기준 (메뉴 탭에서 열 때) */
export function resolveMenuChatOpenPayloadForPageTitle(
  pageTitle: string,
  params: MenuChatOpenPayloadParams,
): ReturnType<typeof buildGuinChatOpenPayloadFromTradeRoom> {
  const t = String(pageTitle || '').trim();
  if (t === '구인' || t.includes('구인')) return buildGuinChatOpenPayloadFromTradeRoom(params);
  if (t === '구직' || t.includes('구직'))
    return buildGujikChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  if (t === '일당' || t.includes('일당'))
    return buildDailyChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  if (t === '아르바이트' || t.includes('아르바이트'))
    return buildAlbaChatOpenPayloadFromTradeRoom(params) as ReturnType<
      typeof buildGuinChatOpenPayloadFromTradeRoom
    >;
  if (t.includes('심부름')) {
    const errandPayload = buildErrandChatOpenPayloadFromTradeRoom(params);
    if (errandPayload) return errandPayload as ReturnType<typeof buildGuinChatOpenPayloadFromTradeRoom>;
  }
  return resolveMenuChatOpenPayloadFromTradeRoom(params);
}

export function resolveMenuChatOpenPayloadFromMatchRow(params: {
  matchRow: Record<string, unknown>;
  originRow: Record<string, unknown> | null;
  allItems: ReadonlyArray<Record<string, unknown>>;
  userName: string;
  authUserId?: string;
  userRole?: string;
  pageTitle: string;
}) {
  const t = String(params.pageTitle || '').trim();
  const base = {
    matchRow: params.matchRow,
    originRow: params.originRow,
    allItems: params.allItems,
    userName: params.userName,
    authUserId: params.authUserId,
    userRole: params.userRole,
  };
  if (t === '구직' || t.includes('구직')) return buildGujikChatOpenPayload(base);
  if (t === '일당' || t.includes('일당')) return buildDailyChatOpenPayload(base);
  if (t === '아르바이트' || t.includes('아르바이트')) return buildAlbaChatOpenPayload(base);
  return buildGuinChatOpenPayload(base);
}

/** payload 의 matchListContextTitle 로 메뉴 ChatStore ensure */
export function ensureMenuMatchTradeRoomFromPayload(payload: {
  originJob?: Record<string, unknown>;
  jobMatchTradeRoomKey?: string;
  requesterUserIdForTrade?: string;
  targetJob?: Record<string, unknown>;
  currentUser: { name: string };
  matchListContextTitle?: string;
}): void {
  if (!payload.originJob || !payload.jobMatchTradeRoomKey || !payload.requesterUserIdForTrade) {
    return;
  }
  const page = String(payload.matchListContextTitle || '구인').trim();
  const store = resolveMenuChatStoreForPage(page);
  store.ensureJobMatchTradeRoom({
    originItem: payload.originJob,
    listPageTitle: page,
    requesterUserId: payload.requesterUserIdForTrade,
    requesterDisplayName:
      String(
        (payload.targetJob as { matchRequesterName?: string } | undefined)?.matchRequesterName ||
          payload.currentUser.name ||
          '신청자',
      ).trim() || '신청자',
  });
}
