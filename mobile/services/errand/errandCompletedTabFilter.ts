import { isErrandOriginListingRow } from '@ilkkun/errand-rules';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { isErrandMatchHistoryApplicant } from './errandMatchHelpers';
import type { ErrandMatchTabViewer } from './errandMatchTabFilter';
import { isErrandMatchFullyComplete } from './errandMatchProgressStatus';

export function isErrandCompletedOriginRow(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || !isErrandOriginListingRow(row)) return false;
  const st = String((row as { status?: string }).status || '').trim();
  const doneAt = Number((row as { errandCompletedAt?: number }).errandCompletedAt || 0);
  return st === '매칭완료' || doneAt > 0;
}

function isCompletedOriginOwner(
  origin: Record<string, unknown>,
  viewer: ErrandMatchTabViewer,
): boolean {
  const uname = String(viewer.userName || '').trim();
  const uid = String(viewer.authUserId || '').trim();
  const byName = String((origin as { name?: string }).name || '').trim() === uname;
  const byId =
    !!uid &&
    String(
      (origin as { authorUserId?: string; userId?: string }).authorUserId ||
        (origin as { userId?: string }).userId ||
        '',
    ).trim() === uid;
  return byName || byId;
}

/** 매칭완료 원글 — 등록자·해당 신청자만 심부름매칭 탭에 노출 */
export function filterErrandCompletedOriginVisibleRow(
  origin: Record<string, unknown>,
  ctx: {
    mhItems: ReadonlyArray<Record<string, unknown>>;
    viewer: ErrandMatchTabViewer;
  },
): boolean {
  if (!isErrandCompletedOriginRow(origin)) return false;
  if (ctx.viewer.userRole === 'admin') return true;
  if (isCompletedOriginOwner(origin, ctx.viewer)) return true;

  const originId = String(getItemId(origin));
  const completedMh = ctx.mhItems.find((mh) => {
    if ((mh as { isMatchHistory?: boolean }).isMatchHistory !== true) return false;
    if (String((mh as { matchOriginId?: string }).matchOriginId || '').trim() !== originId) {
      return false;
    }
    return isErrandMatchFullyComplete(mh);
  });
  if (!completedMh) return false;
  return isErrandMatchHistoryApplicant(completedMh, {
    userName: String(ctx.viewer.userName || ''),
    authUserId: ctx.viewer.authUserId,
  });
}

export function findCompletedMatchRowForOrigin(
  origin: Record<string, unknown>,
  mhItems: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown> | null {
  const originId = String(getItemId(origin));
  let best: Record<string, unknown> | null = null;
  let bestTs = 0;
  for (const mh of mhItems) {
    if ((mh as { isMatchHistory?: boolean }).isMatchHistory !== true) continue;
    if (String((mh as { matchOriginId?: string }).matchOriginId || '').trim() !== originId) {
      continue;
    }
    if (!isErrandMatchFullyComplete(mh)) continue;
    const ts = Number(
      (mh as { errandCompletedAt?: number; matchedAt?: number }).errandCompletedAt ||
        (mh as { matchedAt?: number }).matchedAt ||
        0,
    );
    if (!best || ts >= bestTs) {
      best = mh;
      bestTs = ts;
    }
  }
  return best;
}
