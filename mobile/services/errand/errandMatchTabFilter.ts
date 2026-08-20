import {
  isErrandMatchHistoryRow,
  isLikelyErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import { isFourMenuRecruitMatchHistoryRow } from './errandRecruitRowExclusion';
import { shouldShowErrandMatchHistoryRow } from './errandMatchHelpers';

export type ErrandMatchTabViewer = {
  userName?: string;
  authUserId?: string;
  userRole?: unknown;
};

export function filterErrandMatchTabVisibleRow(
  item: Record<string, unknown>,
  ctx: {
    items: ReadonlyArray<Record<string, unknown>>;
    viewer: ErrandMatchTabViewer;
  },
): boolean {
  if ((item as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
  if (isFourMenuRecruitMatchHistoryRow(item)) return false;
  if (!isErrandMatchHistoryRow(item) && !isLikelyErrandMatchHistoryRow(item)) return false;
  return shouldShowErrandMatchHistoryRow(item, ctx.items, {
    userName: String(ctx.viewer.userName || ''),
    authUserId: ctx.viewer.authUserId,
    userRole: ctx.viewer.userRole as string | undefined,
  });
}
