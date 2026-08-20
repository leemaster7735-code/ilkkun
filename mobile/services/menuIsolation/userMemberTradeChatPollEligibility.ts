/**
 * 메뉴 매칭 1:1 채팅 — 전역 폴링 게이트 (메뉴 스코프별).
 * 매칭·진행 중인 메뉴(guin/gujik/…)만 HTTP bulk pull·미읽음 스캔.
 * 진행 건이 없는 메뉴의 1:1 채팅방은 스캔하지 않음.
 */
import './menuTradeChatBootstrap';
import type { TradeRoomMeta } from '../chat/tradeChatStore';
import { filterMatchOnlyTradeRooms } from './filterMatchOnlyTradeRooms';
import {
  activeMatchHistoryRowForViewer,
  hasActiveMemberTradeProgress,
  menuScopeFromPageTitle,
  menuScopeFromTradeRoomKey,
  resolveMenuScopeFromMatchHistoryRow,
  type MemberTradeChatMenuScope,
  type MemberTradeChatPollViewer,
} from './menuActiveProgressTradeChat';
import { listRegisteredMenuTradeRoomsForUser } from './menuTradeChatRegistry';
import {
  JOBS_MH_FULL_OFFLINE_KEY,
  mhOfflineKey,
  readJobsCacheFallback,
} from '../repositories/jobsListCache';

export type { MemberTradeChatMenuScope, MemberTradeChatPollViewer };
export {
  countActiveMemberTradeProgressOrders,
  hasActiveMemberTradeProgress,
  listActiveMemberTradeProgressOrders,
  menuScopeFromPageTitle,
  menuScopeFromTradeRoomKey,
  resolveMenuScopeFromMatchHistoryRow,
};

const MH_MENU_SCOPES: readonly MemberTradeChatMenuScope[] = [
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
  'shared',
];

function collectActiveMenuScopesFromCachedMatchHistory(
  viewer: MemberTradeChatPollViewer,
): Set<MemberTradeChatMenuScope> {
  const scopes = new Set<MemberTradeChatMenuScope>();

  for (const scope of MH_MENU_SCOPES) {
    const rows = readJobsCacheFallback(mhOfflineKey(scope));
    if (!rows?.length) continue;
    for (const row of rows) {
      if (activeMatchHistoryRowForViewer(row as Record<string, unknown>, viewer)) {
        scopes.add(scope);
        break;
      }
    }
  }

  const legacyRows = readJobsCacheFallback(JOBS_MH_FULL_OFFLINE_KEY);
  if (legacyRows?.length) {
    for (const row of legacyRows) {
      if (!activeMatchHistoryRowForViewer(row as Record<string, unknown>, viewer)) continue;
      scopes.add(resolveMenuScopeFromMatchHistoryRow(row as Record<string, unknown>));
    }
  }

  return scopes;
}

/** 매칭·진행 중인 메뉴 스코프만 — 없으면 빈 Set */
export function getActiveMemberTradeChatPollMenuScopes(
  viewer: MemberTradeChatPollViewer,
): ReadonlySet<MemberTradeChatMenuScope> {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return new Set();

  const scopes = collectActiveMenuScopesFromCachedMatchHistory(viewer);

  const matchRooms = filterMatchOnlyTradeRooms(listRegisteredMenuTradeRoomsForUser(uid, []));
  for (const meta of matchRooms) {
    const scope = menuScopeFromTradeRoomKey(meta.roomKey);
    if (scopes.has(scope)) continue;
    // 방만 있고 진행 MH 가 캐시에 없으면 스캔 제외(완료·유휴 메뉴 발열 방지)
  }

  return scopes;
}

export function userNeedsMemberTradeChatPoll(viewer: MemberTradeChatPollViewer): boolean {
  return hasActiveMemberTradeProgress(viewer);
}

/** 전역 bulk pull·미읽음 알림 — 활성 메뉴 스코프의 매칭 1:1 방만 */
export function listMemberTradeRoomsForPoll(viewer: MemberTradeChatPollViewer): TradeRoomMeta[] {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return [];

  const scopes = getActiveMemberTradeChatPollMenuScopes(viewer);
  if (scopes.size === 0) return [];

  const matchRooms = filterMatchOnlyTradeRooms(listRegisteredMenuTradeRoomsForUser(uid, []));
  return matchRooms.filter((meta) => scopes.has(menuScopeFromTradeRoomKey(meta.roomKey)));
}
