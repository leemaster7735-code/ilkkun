import {
  isRecruitJobMatchHistoryRow,
  isRecruitMatchHistoryListRow,
  shouldShowRecruitMatchHistoryRow,
} from './gujikMatchHelpers';

export type GujikMatchTabViewer = {
  userName?: string;
  authUserId?: string;
  userRole?: unknown;
};

export function isGujikMatchTabHandshakeRow(item: unknown): boolean {
  return isRecruitMatchHistoryListRow(item) || isRecruitJobMatchHistoryRow(item);
}

/** 구직매칭 탭에 표시할 MH 행 — matchHistoryRules 대신 구직 전용 */
export function filterGujikMatchTabVisibleRow(
  item: Record<string, unknown>,
  ctx: {
    items: ReadonlyArray<Record<string, unknown>>;
    viewer: GujikMatchTabViewer;
  },
): boolean {
  const isMh =
    item.isMatchHistory === true ||
    String(item.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';
  if (!isMh) return false;

  const src = String(item.matchSourcePage || '').trim();
  if (src && src !== '구직') return false;
  if (!isGujikMatchTabHandshakeRow(item)) return false;

  return shouldShowRecruitMatchHistoryRow(item, ctx.items, {
    userName: ctx.viewer.userName,
    authUserId: ctx.viewer.authUserId,
    userRole: ctx.viewer.userRole,
  });
}
