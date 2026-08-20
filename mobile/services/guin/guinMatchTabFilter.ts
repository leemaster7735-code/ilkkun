import {
  findOriginListing,
  isRecruitJobMatchHistoryRow,
  isRecruitMatchHistoryListRow,
} from './guinMhRows';
import { shouldShowRecruitMatchHistoryRow } from './guinMatchUi';

export type GuinMatchTabViewer = {
  userName?: string;
  authUserId?: string;
  userRole?: unknown;
};

export function isGuinMatchTabHandshakeRow(item: unknown): boolean {
  return isRecruitMatchHistoryListRow(item) || isRecruitJobMatchHistoryRow(item);
}

/** 구인매칭 ?? ?시??MH ????matchHistoryRules ???구인 ?용 */
export function filterGuinMatchTabVisibleRow(
  item: Record<string, unknown>,
  ctx: {
    items: ReadonlyArray<Record<string, unknown>>;
    viewer: GuinMatchTabViewer;
  },
): boolean {
  const isMh =
    item.isMatchHistory === true ||
    String(item.isMatchHistory ?? '')
      .trim()
      .toLowerCase() === 'true';
  if (!isMh) return false;

  const src = String(item.matchSourcePage || '').trim();
  if (src && src !== '구인') {
    // If matchSourcePage is present but not '구인', allow the row
    // when it references a 구인 origin (posting/seeker) in the current items.
    const oid = String(item.matchOriginId || '').trim();
    if (!oid) return false;
    const origin = findOriginListing(ctx.items as Array<Record<string, unknown>>, oid);
    if (!origin) return false;
    const t = String((origin as any).type || '').trim();
    if (t !== 'posting' && t !== 'seeker') return false;
  }
  if (!isGuinMatchTabHandshakeRow(item)) return false;

  return shouldShowRecruitMatchHistoryRow(item, ctx.items, {
    userName: ctx.viewer.userName,
    authUserId: ctx.viewer.authUserId,
    userRole: ctx.viewer.userRole,
  });
}
