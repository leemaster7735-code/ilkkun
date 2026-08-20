/**

 * Ρ4޴ Ī  ?   Ʈ ȭ

 */

import { ENDPOINTS } from '../api/endpoints';

import { postMatch } from './guinMatchHttp';

import { getItemId } from '../../components/mobile/utils/itemHelpers';

import {
  buildRecruitOriginCancelPatch,
  pickRecruitListingIdentityPatch,
  preserveRecruitListingIdentityFields,
} from './guinSlots';
import {
  guinMhPairRowIds,
  recruitMatchHistoryStableId,
} from './guinMhRows';

import { safeNotifyJobsListRefresh } from './guinListRefresh';

import {

  invalidateJobsListLiveCache,

  invalidateJobsMatchHistoryLiveCache,

} from './guinRepoAccess';

import { GUIN_MH_PAGE_TITLE } from './guinUiCanonical';

import { markJobDeletedLocally } from './guinDeletedJobs';

import { markGuinMatchHistoryCancelled } from './guinCancelledMatchHistory';



export type GuinMatchCancelServerResponse = {

  ok?: boolean;

  origin?: Record<string, unknown>;

  matchHistoryId?: string;

  cancelled?: boolean;

  matchHistoryIdsToRemove?: string[];

};



export type GuinMatchCancelPayload = {

  matchHistoryId: string;

  originId: string;

  originPatch: Record<string, unknown>;

  mhStableId: string;

  pairRowIds: string[];

};



export function buildGuinMatchCancelPayload(

  job: Record<string, unknown>,

  viewer: { userName: string; authUserId?: string },

): GuinMatchCancelPayload {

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

  const pairRowIds = guinMhPairRowIds(mhRowId);

  const resetStatus =
    String((job as any).type || '').trim() === 'posting' ? '구인중' : '대기중';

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

    pairRowIds,

  };

}



export async function syncGuinMatchCancelToServer(

  payload: GuinMatchCancelPayload,

): Promise<GuinMatchCancelServerResponse> {

  try {

    const body = await postMatch(
      ENDPOINTS.GUIN.MATCH_CANCEL,

      {

        matchHistoryId: payload.matchHistoryId,

        originId: payload.originId,

        originPatch: payload.originPatch,

        mhStableId: payload.mhStableId,

        pairRowIds: payload.pairRowIds,

      },

    );

    const parsed =

      body && typeof body === 'object'

        ? (body as GuinMatchCancelServerResponse)

        : { ok: false };

    invalidateJobsListLiveCache('구인');

    invalidateJobsMatchHistoryLiveCache();

    safeNotifyJobsListRefresh('구인');

    safeNotifyJobsListRefresh(GUIN_MH_PAGE_TITLE);

    return parsed;

  } catch (e) {

    console.error('[guinMatchCancel] server sync failed', e);

    throw e;

  }

}



/**  blocklist ( match-cancel  ) */

export function markGuinMatchCancelledLocally(

  job: Record<string, unknown>,

  payload: GuinMatchCancelPayload,

): void {

  const removeIds = [

    ...payload.pairRowIds,

    payload.matchHistoryId,

    payload.mhStableId,

  ].filter(Boolean);

  for (const id of [...new Set(removeIds.map((x) => String(x).trim()).filter(Boolean))]) {

    markJobDeletedLocally(id);

  }

  markGuinMatchHistoryCancelled(job);

}



export function applyGuinMatchCancelOriginToItems<T extends Record<string, unknown>>(

  prev: T[],

  payload: GuinMatchCancelPayload,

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

  const removeSet = new Set(

    [...payload.pairRowIds, payload.matchHistoryId, payload.mhStableId]

      .map((x) => String(x).trim())

      .filter(Boolean),

  );

  return prev

    .map((i) => {

      if (String(getItemId(i)) !== oid) return i;

      return preserveRecruitListingIdentityFields(

        { ...i, ...patch, isMatchHistory: false } as Record<string, unknown>,

        i as Record<string, unknown>,

      ) as T;

    })

    .filter((i) => !removeSet.has(String(getItemId(i))));

}



export function applyOptimisticGuinMatchCancel<T extends Record<string, unknown>>(

  prev: T[],

  payload: GuinMatchCancelPayload,

): { nextItems: T[]; originPatch: Record<string, unknown> } {

  return {

    nextItems: applyGuinMatchCancelOriginToItems(prev, payload),

    originPatch: payload.originPatch,

  };

}

