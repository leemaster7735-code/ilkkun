/**
 * 일당·4메뉴 매칭 취소 — 서버 단일 트랜잭션 동기화
 */
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './dailyMatchHttp';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  buildRecruitOriginCancelPatch,
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
  recruitMatchHistoryStableId,
} from './dailyMatchHelpers';
import { safeNotifyJobsListRefresh } from './dailyListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './dailyRepoAccess';
import { DAILY_MH_PAGE_TITLE } from './dailyUiCanonical';
import { markJobDeletedLocally } from './dailyDeletedJobs';
import { markDailyMatchHistoryCancelled } from './dailyCancelledMatchHistory';

export type DailyMatchCancelServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistoryId?: string;
  cancelled?: boolean;
};

export type DailyMatchCancelPayload = {
  matchHistoryId: string;
  originId: string;
  originPatch: Record<string, unknown>;
  mhStableId: string;
};

export function buildDailyMatchCancelPayload(
  job: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): DailyMatchCancelPayload {
  const mhRowId = String(getItemId(job)).trim();
  const oid = String((job as any).matchOriginId || '').trim();
  const mhReqUid = String(
    (job as any).matchRequesterUserId || viewer.authUserId || '',
  ).trim();
  const mhReqName = String(
    (job as any).matchRequesterName ||
      (job as any).matchedPartner?.name ||
      viewer.userName ||
      '',
  ).trim();
  const mhStableId =
    oid && (mhReqUid || mhReqName)
      ? recruitMatchHistoryStableId(oid, mhReqUid, mhReqName)
      : mhRowId;
  const resetStatus =
    String((job as any).type || '').trim() === 'posting' ? '일당중' : '대기중';
  const originStub = {
    id: oid,
    recruitCurrent: Number((job as any).recruitCurrent ?? 1),
    type: (job as any).type,
    ...pickRecruitListingIdentityPatch(job),
  };
  const originPatch = buildRecruitOriginCancelPatch(
    originStub as Record<string, unknown>,
    resetStatus,
  );
  return {
    matchHistoryId: mhRowId,
    originId: oid,
    originPatch,
    mhStableId,
  };
}

export async function syncDailyMatchCancelToServer(
  payload: DailyMatchCancelPayload,
): Promise<DailyMatchCancelServerResponse> {
  try {
    const body = await postMatch(
      ENDPOINTS.DAILY_WAGE.MATCH_CANCEL,
      {
        matchHistoryId: payload.matchHistoryId,
        originId: payload.originId,
        originPatch: payload.originPatch,
      },
    );
    const parsed =
      body && typeof body === 'object'
        ? (body as DailyMatchCancelServerResponse)
        : { ok: false };
    invalidateJobsListLiveCache('일당');
    invalidateJobsMatchHistoryLiveCache();
    safeNotifyJobsListRefresh('일당');
    safeNotifyJobsListRefresh(DAILY_MH_PAGE_TITLE);
    return parsed;
  } catch (e) {
    console.error('[dailyMatchCancel] server sync failed', e);
    throw e;
  }
}

/** 로컬 blocklist 정리(서버 match-cancel 성공 후) */
export function markDailyMatchCancelledLocally(
  job: Record<string, unknown>,
  payload: DailyMatchCancelPayload,
): void {
  const mhRowId = payload.matchHistoryId;
  markJobDeletedLocally(mhRowId);
  if (payload.mhStableId !== mhRowId) {
    markJobDeletedLocally(payload.mhStableId);
  }
  markDailyMatchHistoryCancelled(job);
}

export function applyDailyMatchCancelOriginToItems<T extends Record<string, unknown>>(
  prev: T[],
  payload: DailyMatchCancelPayload,
  serverOrigin?: Record<string, unknown> | null,
): T[] {
  const oid = payload.originId;
  const patch = serverOrigin
    ? preserveRecruitListingIdentityFields(
        {
          ...payload.originPatch,
          ...serverOrigin,
          id: oid,
          isMatchHistory: false,
        },
        payload.originPatch,
      )
    : payload.originPatch;
  return prev
    .map((i) => {
      if (String(getItemId(i)) !== oid) return i;
      return preserveRecruitListingIdentityFields(
        { ...i, ...patch, isMatchHistory: false } as Record<string, unknown>,
        i as Record<string, unknown>,
      ) as T;
    })
    .filter(
      (i) =>
        String(getItemId(i)) !== payload.matchHistoryId &&
        String(getItemId(i)) !== payload.mhStableId,
    );
}

export function applyOptimisticDailyMatchCancel<T extends Record<string, unknown>>(
  prev: T[],
  payload: DailyMatchCancelPayload,
): { nextItems: T[]; originPatch: Record<string, unknown> } {
  return {
    nextItems: applyDailyMatchCancelOriginToItems(prev, payload),
    originPatch: payload.originPatch,
  };
}
