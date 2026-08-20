import {
  isRecruitJobMatchHistoryRow,
  isRecruitMatchHistoryListRow,
  shouldShowRecruitMatchHistoryRow,
} from './albaMatchHelpers';

export type AlbaMatchTabViewer = {
  userName?: string;
  authUserId?: string;
  userRole?: unknown;
};

export function isAlbaMatchTabHandshakeRow(item: unknown): boolean {
  return isRecruitMatchHistoryListRow(item) || isRecruitJobMatchHistoryRow(item);
}

/** 아르바이트매칭 탭에 표시할 MH 행 — matchHistoryRules 대신 아르바이트 전용 */
export function filterAlbaMatchTabVisibleRow(
  item: Record<string, unknown>,
  ctx: {
    items: ReadonlyArray<Record<string, unknown>>;
    viewer: AlbaMatchTabViewer;
  },
): boolean {
  const isMh =
    item.isMatchHistory === true ||
    String(item.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';
  if (!isMh) return false;

  const src = String(item.matchSourcePage || '').trim();
  if (src && src !== '아르바이트') return false;
  if (!isAlbaMatchTabHandshakeRow(item)) return false;

  return shouldShowRecruitMatchHistoryRow(item, ctx.items, {
    userName: ctx.viewer.userName,
    authUserId: ctx.viewer.authUserId,
    userRole: ctx.viewer.userRole,
  });
}
