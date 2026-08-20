import {
  isErrandCategoryRow,
  isErrandOriginListingRow,
  isErrandMatchHistoryRow,
} from '@ilkkun/errand-rules';
import { isMatchHistoryPageTitle } from '../constants/matchHistoryPageTitle';
import { getItemId } from '../utils/itemHelpers';
import { isErrandOriginListingOwner } from '../../../services/errand/errandMatchHelpers';
import { loadMemberProfile, readCurrentLoginId } from '../../../services/errand/errandPlatform';

export type ErrandCardClickAction =
  | { type: 'openErrandCompletedDetail'; item: any }
  | { type: 'openMatching'; job: any; entrySource: 'list' | null }
  | { type: 'editItem'; item: any }
  | { type: 'pass' };

export interface ErrandCardClickContext {
  title: string;
  userName: string;
  authUserId?: string;
  memberNo?: string;
  superAdmin: boolean;
  isErrandCompletedPage: boolean;
  items?: ReadonlyArray<Record<string, unknown>>;
}

/** 목록 카드 클릭 — 수동 배차(신청 모달). 별도 거리·쿨다운·중복 알림 규칙 없음. */
export function resolveErrandCardClick(
  item: any,
  ctx: ErrandCardClickContext,
): ErrandCardClickAction {
  if (ctx.isErrandCompletedPage && isErrandOriginListingRow(item)) {
    return { type: 'openErrandCompletedDetail', item };
  }

  if (isMatchHistoryPageTitle(ctx.title) && isErrandMatchHistoryRow(item)) {
    return { type: 'pass' };
  }

  if (!isErrandCategoryRow({ category: ctx.title })) return { type: 'pass' };

  const uid = String(ctx.authUserId || readCurrentLoginId() || '').trim();
  const myMemberNo =
    String(ctx.memberNo || '').trim() ||
    String(loadMemberProfile(uid)?.memberNo || '').trim();
  const isMyErrand = isErrandOriginListingOwner(item as Record<string, unknown>, {
    userName: ctx.userName,
    authUserId: uid || undefined,
    memberNo: myMemberNo || undefined,
  });

  if (!ctx.superAdmin && isMyErrand) {
    return { type: 'openMatching', job: item, entrySource: 'list' };
  }

  return { type: 'openMatching', job: item, entrySource: 'list' };
}
