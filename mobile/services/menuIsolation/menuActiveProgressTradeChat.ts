/**
 * 메뉴 매칭 1:1 채팅 — 진행·매칭 중 MH 와 연결된 방만 활성.
 *
 * 모바일 채팅 페이지 규칙:
 * - 매칭·진행 중일 때만 메뉴별 채팅 페이지 활성(탭 표시·구독·폴링)
 * - 진행 건 없음·매칭완료·취소 시 자동 비활성(탭 숨김·목록 탭 복귀·백그라운드 중단)
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import type { TradeRoomMeta } from '../chat/tradeChatStore';
import { isActiveProgressMatchRow } from '../progress/progressMatchTabDateFilter';
import {
  JOBS_MH_FULL_OFFLINE_KEY,
  mhOfflineKey,
  readJobsCacheFallback,
} from '../repositories/jobsListCache';

export type MemberTradeChatPollViewer = {
  authUserId?: string;
  userName?: string;
};

export type MemberTradeChatMenuScope =
  | 'guin'
  | 'gujik'
  | 'daily'
  | 'alba'
  | 'errand'
  | 'auction'
  | 'storeTransfer'
  | 'shared';

const MENU_SCOPE_RE = /^(guin|gujik|daily|alba|errand|auction|storeTransfer|lease)_(.+)$/;

const PAGE_TO_MENU_SCOPE: Record<string, MemberTradeChatMenuScope> = {
  구인: 'guin',
  구직: 'gujik',
  일당: 'daily',
  아르바이트: 'alba',
  심부름: 'errand',
  부동산: 'storeTransfer',
  '매장 양도양수': 'storeTransfer',
  상점승계: 'storeTransfer',
  상품판매: 'auction',
  상품경매: 'auction',
  폐업제품: 'auction',
};

const RAW_MENU_SCOPES = new Set<string>([
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
]);

/** roomKey 접두 — guin_t2_* 등 */
export function menuScopeFromTradeRoomKey(roomKey: string): MemberTradeChatMenuScope {
  const m = MENU_SCOPE_RE.exec(String(roomKey || ''));
  if (!m) return 'shared';
  if (m[1] === 'lease') return 'storeTransfer';
  return m[1] as MemberTradeChatMenuScope;
}

export function menuScopeFromPageTitle(pageTitle: string): MemberTradeChatMenuScope {
  const t = String(pageTitle || '').trim();
  if (RAW_MENU_SCOPES.has(t)) return t as MemberTradeChatMenuScope;
  if (PAGE_TO_MENU_SCOPE[t]) return PAGE_TO_MENU_SCOPE[t];
  if (t.includes('심부')) return 'errand';
  if (t.includes('부동') || t.includes('양도') || t.includes('승계')) return 'storeTransfer';
  if (t.includes('상품') || t.includes('폐업') || t.includes('경매')) return 'auction';
  if (t.includes('구직')) return 'gujik';
  if (t.includes('일당')) return 'daily';
  if (t.includes('아르바이트') || t.includes('알바')) return 'alba';
  if (t.includes('구인')) return 'guin';
  return 'shared';
}

export function resolveMenuScopeFromMatchHistoryRow(
  row: Record<string, unknown>,
): MemberTradeChatMenuScope {
  const page = String(row.matchSourcePage || row.page || row.category || '').trim();
  return menuScopeFromPageTitle(page);
}

function normName(s: string): string {
  return String(s || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function rowInvolvesViewer(
  row: Record<string, unknown>,
  viewer: MemberTradeChatPollViewer,
): boolean {
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const idFields = [
      row.authorUserId,
      row.userId,
      row.matchRequesterUserId,
      row.matchOriginAuthorUserId,
      row.buyerUserId,
      row.sellerUserId,
      (row.matchedPartner as { userId?: unknown } | undefined)?.userId,
    ];
    if (idFields.some((f) => String(f ?? '').trim() === uid)) return true;
  }
  const un = normName(viewer.userName || '');
  if (!un) return false;
  const nameFields = [
    row.name,
    row.matchRequesterName,
    row.matchOriginAuthorName,
    (row.matchedPartner as { name?: unknown } | undefined)?.name,
  ];
  return nameFields.some((f) => normName(String(f ?? '')) === un);
}

/** 매칭·진행 중만 — 완료(매칭완료 등) 건은 채팅 runtime·폴링에서 제외 */
export function activeMatchHistoryRowForViewer(
  row: Record<string, unknown>,
  viewer: MemberTradeChatPollViewer,
): boolean {
  if ((row as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  if (!rowInvolvesViewer(row, viewer)) return false;
  return isActiveProgressMatchRow(row);
}

function collectActiveMatchHistoryRowsForMenuScope(
  viewer: MemberTradeChatPollViewer,
  menuScope: MemberTradeChatMenuScope,
): Record<string, unknown>[] {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid || menuScope === 'shared') return [];

  const out: Record<string, unknown>[] = [];
  const scoped = readJobsCacheFallback(mhOfflineKey(menuScope));
  if (scoped?.length) {
    for (const row of scoped) {
      if (activeMatchHistoryRowForViewer(row as Record<string, unknown>, viewer)) {
        out.push(row as Record<string, unknown>);
      }
    }
  }

  const legacyRows = readJobsCacheFallback(JOBS_MH_FULL_OFFLINE_KEY);
  if (legacyRows?.length) {
    for (const row of legacyRows) {
      const r = row as Record<string, unknown>;
      if (!activeMatchHistoryRowForViewer(r, viewer)) continue;
      if (resolveMenuScopeFromMatchHistoryRow(r) !== menuScope) continue;
      out.push(r);
    }
  }

  return out;
}

const ALL_MEMBER_TRADE_MENU_SCOPES: readonly MemberTradeChatMenuScope[] = [
  'guin',
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
];

/** 진행 중 매칭·심부름·거래 MH 행 — 전역 채팅 폴링 게이트용 */
export function listActiveMemberTradeProgressOrders(
  viewer: MemberTradeChatPollViewer,
): Record<string, unknown>[] {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return [];

  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (const scope of ALL_MEMBER_TRADE_MENU_SCOPES) {
    for (const row of collectActiveMatchHistoryRowsForMenuScope(viewer, scope)) {
      const id = String(getItemId(row) || '').trim();
      if (id) {
        if (seen.has(id)) continue;
        seen.add(id);
      }
      out.push(row);
    }
  }
  return out;
}

export function countActiveMemberTradeProgressOrders(viewer: MemberTradeChatPollViewer): number {
  return listActiveMemberTradeProgressOrders(viewer).length;
}

/** MH 캐시 스캔 스로틀 — wake 이벤트 연속 시 O(n) 반복 스캔·CPU 누적 방지 */
const PROGRESS_SCAN_CACHE_MS = 4_000;
let progressScanCacheKey = '';
let progressScanCacheAt = 0;
let progressScanCacheResult = false;

const progressInvalidateListeners = new Set<() => void>();
let progressInvalidateCoalesce: number | null = null;

/** bust 후 구독자 1회 coalesce — mhWake·Provider·MobileApp 중복 스캔 방지 */
export function subscribeMemberTradeProgressInvalidate(listener: () => void): () => void {
  progressInvalidateListeners.add(listener);
  return () => {
    progressInvalidateListeners.delete(listener);
  };
}

function emitProgressInvalidate(): void {
  if (typeof window === 'undefined') {
    for (const l of progressInvalidateListeners) {
      try {
        l();
      } catch {
        /* ignore */
      }
    }
    return;
  }
  if (progressInvalidateCoalesce != null) return;
  progressInvalidateCoalesce = window.setTimeout(() => {
    progressInvalidateCoalesce = null;
    for (const l of progressInvalidateListeners) {
      try {
        l();
      } catch {
        /* ignore */
      }
    }
  }, 80);
}

export function bustActiveMemberTradeProgressCache(): void {
  progressScanCacheAt = 0;
  emitProgressInvalidate();
}

function viewerProgressCacheKey(viewer: MemberTradeChatPollViewer): string {
  return `${String(viewer.authUserId || '').trim()}|${String(viewer.userName || '').trim()}`;
}

function scanHasActiveMemberTradeProgress(viewer: MemberTradeChatPollViewer): boolean {
  const uid = String(viewer.authUserId || '').trim();
  if (!uid) return false;

  for (const scope of ALL_MEMBER_TRADE_MENU_SCOPES) {
    const scoped = readJobsCacheFallback(mhOfflineKey(scope));
    if (!scoped?.length) continue;
    for (const row of scoped) {
      if (activeMatchHistoryRowForViewer(row as Record<string, unknown>, viewer)) {
        return true;
      }
    }
  }

  const legacyRows = readJobsCacheFallback(JOBS_MH_FULL_OFFLINE_KEY);
  if (legacyRows?.length) {
    for (const row of legacyRows) {
      if (activeMatchHistoryRowForViewer(row as Record<string, unknown>, viewer)) {
        return true;
      }
    }
  }
  return false;
}

export function hasActiveMemberTradeProgressForMenu(
  menuScope: MemberTradeChatMenuScope,
  viewer: MemberTradeChatPollViewer,
): boolean {
  return collectActiveMatchHistoryRowsForMenuScope(viewer, menuScope).length > 0;
}

/** 진행 건 1건 이상 — false 면 전역 채팅 HTTP 폴링 OFF(SSE 전용) */
export function hasActiveMemberTradeProgress(viewer: MemberTradeChatPollViewer): boolean {
  const key = viewerProgressCacheKey(viewer);
  const now = Date.now();
  if (key === progressScanCacheKey && now - progressScanCacheAt < PROGRESS_SCAN_CACHE_MS) {
    return progressScanCacheResult;
  }
  const result = scanHasActiveMemberTradeProgress(viewer);
  progressScanCacheKey = key;
  progressScanCacheAt = now;
  progressScanCacheResult = result;
  return result;
}

export function menuScopeHasActiveProgressChat(
  viewer: MemberTradeChatPollViewer,
  menuScope: MemberTradeChatMenuScope,
): boolean {
  return collectActiveMatchHistoryRowsForMenuScope(viewer, menuScope).length > 0;
}

export function tradeRoomMatchesActiveProgressRow(
  meta: TradeRoomMeta,
  row: Record<string, unknown>,
): boolean {
  const listingId = String(meta.listingId || '').trim();
  const buyerUid = String(meta.buyerUserId || '').trim();
  if (!listingId || !buyerUid) return false;

  const originId = String(row.matchOriginId || '').trim();
  const rowId = String(getItemId(row) || '').trim();
  const reqUid = String(row.matchRequesterUserId || row.buyerUserId || '').trim();

  const listingMatch =
    listingId === originId || listingId === rowId || (!!originId && originId === listingId);
  const userMatch = !reqUid || buyerUid === reqUid;
  return listingMatch && userMatch;
}

/** 진행·매칭 중 MH 와 연결된 trade 방만 — 유휴·완료 메뉴 발열 방지 */
export function filterActiveProgressTradeRooms(
  rooms: TradeRoomMeta[],
  viewer: MemberTradeChatPollViewer,
  menuScope: MemberTradeChatMenuScope,
): TradeRoomMeta[] {
  const activeRows = collectActiveMatchHistoryRowsForMenuScope(viewer, menuScope);
  if (activeRows.length === 0) return [];
  return rooms.filter((meta) => {
    if (menuScope !== 'shared' && menuScopeFromTradeRoomKey(meta.roomKey) !== menuScope) {
      return false;
    }
    return activeRows.some((row) => tradeRoomMatchesActiveProgressRow(meta, row));
  });
}
