import {
  isRecruitJobMatchHistoryRow,
  isRecruitMatchHistoryListRow,
  shouldShowRecruitMatchHistoryRow,
} from './dailyMatchHelpers';

export type DailyMatchTabViewer = {
  userName?: string;
  authUserId?: string;
  userRole?: unknown;
};

export function isDailyMatchTabHandshakeRow(item: unknown): boolean {
  return isRecruitMatchHistoryListRow(item) || isRecruitJobMatchHistoryRow(item);
}

/** 일당매칭 탭에 표시할 MH 행 — matchHistoryRules 대신 일당 전용 */
export function filterDailyMatchTabVisibleRow(
  item: Record<string, unknown>,
  ctx: {
    items: ReadonlyArray<Record<string, unknown>>;
    viewer: DailyMatchTabViewer;
  },
): boolean {
  const isMh =
    item.isMatchHistory === true ||
    String(item.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';
  if (!isMh) return false;

  const src = String(item.matchSourcePage || '').trim();
  if (src && src !== '일당') return false;
  if (!isDailyMatchTabHandshakeRow(item)) return false;

  return shouldShowRecruitMatchHistoryRow(item, ctx.items, {
    userName: ctx.viewer.userName,
    authUserId: ctx.viewer.authUserId,
    userRole: ctx.viewer.userRole,
  });
}
