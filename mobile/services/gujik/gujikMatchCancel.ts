/**
 * 구직·4메뉴 매칭 취소 — 서버 단일 트랜잭션 동기화
 */
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './gujikMatchHttp';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  buildRecruitOriginCancelPatch,
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
  recruitMatchHistoryStableId,
} from './gujikMatchHelpers';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './gujikRepoAccess';
import { SEEKER_MH_PAGE_TITLE } from './gujikUiCanonical';
import { markJobDeletedLocally } from './gujikDeletedJobs';
import { markGujikMatchHistoryCancelled } from './gujikCancelledMatchHistory';

export type GujikMatchCancelServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistoryId?: string;
  cancelled?: boolean;
};

export type GujikMatchCancelPayload = {
  matchHistoryId: string;
  originId: string;
  originPatch: Record<string, unknown>;
  mhStableId: string;
};

export function buildGujikMatchCancelPayload(
  job: Record<string, unknown>,
  viewer: { userName: string; authUserId?: string },
): GujikMatchCancelPayload {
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
    String((job as any).type || '').trim() === 'posting' ? '구직중' : '대기중';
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

export async function syncGujikMatchCancelToServer(
  payload: GujikMatchCancelPayload,
): Promise<GujikMatchCancelServerResponse> {
  try {
    const body = await postMatch(
      ENDPOINTS.GUJIK.MATCH_CANCEL,
      {
        matchHistoryId: payload.matchHistoryId,
        originId: payload.originId,
        originPatch: payload.originPatch,
      },
    );
    const parsed =
      body && typeof body === 'object'
        ? (body as GujikMatchCancelServerResponse)
        : { ok: false };
    invalidateJobsListLiveCache('구직');
    invalidateJobsMatchHistoryLiveCache();
    safeNotifyJobsListRefresh('구직');
    safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE);
    return parsed;
  } catch (e) {
    console.error('[gujikMatchCancel] server sync failed', e);
    throw e;
  }
}

/** 로컬 blocklist 정리(서버 match-cancel 성공 후) */
export function markGujikMatchCancelledLocally(
  job: Record<string, unknown>,
  payload: GujikMatchCancelPayload,
): void {
  const mhRowId = payload.matchHistoryId;
  markJobDeletedLocally(mhRowId);
  if (payload.mhStableId !== mhRowId) {
    markJobDeletedLocally(payload.mhStableId);
  }
  markGujikMatchHistoryCancelled(job);
}

export function applyGujikMatchCancelOriginToItems<T extends Record<string, unknown>>(
  prev: T[],
  payload: GujikMatchCancelPayload,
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

export function applyOptimisticGujikMatchCancel<T extends Record<string, unknown>>(
  prev: T[],
  payload: GujikMatchCancelPayload,
): { nextItems: T[]; originPatch: Record<string, unknown> } {
  return {
    nextItems: applyGujikMatchCancelOriginToItems(prev, payload),
    originPatch: payload.originPatch,
  };
}
