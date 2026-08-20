/**
 *  û ĪȮ() POST /api/jobs/match-finalize
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { preserveRecruitListingIdentityFields, recruitCompletedSlots, recruitTotalSlots } from './guinSlots';
import {
  guinMhPairBaseId,
  guinMhPairRowIds,
  isRecruitJobMatchHistoryRow,
} from './guinMhRows';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
  seedJobsMatchHistoryPeekCache,
} from './guinRepoAccess';
import { GUIN_STATUS, GUIN_MH_PAGE_TITLE, GUIN_LIVE_MATCH_ACTIVE_STATUSES } from './guinUiCanonical';
import { dispatchGuinMhSync } from './guinMhSyncEvents';

const ACTIVE_SIBLING_STATUSES = new Set([...GUIN_LIVE_MATCH_ACTIVE_STATUSES, '']);

function winnerPairIdSet(winnerId: string): Set<string> {
  return new Set(
    guinMhPairRowIds(winnerId)
      .map((id) => String(id).trim())
      .filter(Boolean),
  );
}

function isSameMhPair(a: string, b: string): boolean {
  const ba = guinMhPairBaseId(a);
  const bb = guinMhPairBaseId(b);
  return !!ba && !!bb && ba === bb;
}

function isActiveSiblingMh(row: Record<string, unknown>, winnerId: string): boolean {
  if (!isRecruitJobMatchHistoryRow(row)) return false;
  const rowId = String(getItemId(row)).trim();
  if (!rowId || isSameMhPair(rowId, winnerId)) return false;
  if (winnerPairIdSet(winnerId).has(rowId)) return false;
  const st = String((row as any).status || '').trim();
  if (
    (row as any).matchLost === true ||
    (row as any).matchQuotaClosed === true ||
    st === '마감' ||
    st === GUIN_STATUS.FAILED ||
    st === GUIN_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === GUIN_STATUS.GUIN_CONFIRMED
  ) {
    return false;
  }
  return ACTIVE_SIBLING_STATUSES.has(st);
}

export type GuinMatchFinalizeServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
  alreadyComplete?: boolean;
  message?: string;
};

export type GuinMatchFinalizePayload = {
  matchHistoryId: string;
  originId: string;
  siblingMatchHistoryIds: string[];
};

export function buildGuinMatchFinalizePayload(
  job: Record<string, unknown>,
  allItems: ReadonlyArray<Record<string, unknown>>,
): GuinMatchFinalizePayload {
  const mhRowId = String(getItemId(job)).trim();
  const oid = String((job as any).matchOriginId || '').trim();
  const siblingMatchHistoryIds = allItems
    .filter((r) => {
      if (String((r as any).matchOriginId || '').trim() !== oid) return false;
      return isActiveSiblingMh(r as Record<string, unknown>, mhRowId);
    })
    .map((r) => String(getItemId(r)).trim())
    .filter(Boolean);
  return { matchHistoryId: mhRowId, originId: oid, siblingMatchHistoryIds };
}

async function postMatchFinalize(
  path: string,
  payload: GuinMatchFinalizePayload,
  viewer?: { userName?: string },
): Promise<unknown> {
  return httpClient(path, {
    method: 'POST',
    body: JSON.stringify({
      matchHistoryId: payload.matchHistoryId,
      originId: payload.originId,
      siblingMatchHistoryIds: payload.siblingMatchHistoryIds,
      userName: String(viewer?.userName || '').trim() || undefined,
    }),
  });
}

function parseFinalizeErrorMessage(err: unknown): string {
  const msg = String((err as { message?: string })?.message || '').trim();
  if (msg) return msg;
  return '';
}

export async function syncGuinMatchFinalizeToServer(
  payload: GuinMatchFinalizePayload,
  viewer?: { userName?: string },
): Promise<GuinMatchFinalizeServerResponse> {
  try {
    let body: unknown;
    let lastErr: unknown;
    for (const path of [ENDPOINTS.GUIN.MATCH_FINALIZE]) {
      try {
        body = await postMatchFinalize(path, payload, viewer);
        lastErr = undefined;
        break;
      } catch (err) {
        lastErr = err;
        const status = (err as { status?: number })?.status;
        if (status === 404 || status === 403 || status === 502 || status === 503) continue;
        const detail = parseFinalizeErrorMessage(err);
        return {
          ok: false,
          message: detail || '매칭 확정에 실패했습니다.',
        };
      }
    }
    if (lastErr) {
      const detail = parseFinalizeErrorMessage(lastErr);
      return {
        ok: false,
        message: detail || '매칭 확정에 실패했습니다.',
      };
    }
    const parsed =
      body && typeof body === 'object'
        ? (body as GuinMatchFinalizeServerResponse)
        : { ok: false };
    const success =
      parsed?.ok !== false &&
      (!!parsed?.matchHistory || !!parsed?.alreadyComplete || parsed?.ok === true);
    if (!success) {
      return { ...parsed, ok: false };
    }
    invalidateJobsListLiveCache('구인');
    invalidateJobsMatchHistoryLiveCache();
    if (parsed.matchHistory && typeof parsed.matchHistory === 'object') {
      seedJobsMatchHistoryPeekCache([parsed.matchHistory as Record<string, unknown>]);
    }
    safeNotifyJobsListRefresh('구인', { immediate: true });
    safeNotifyJobsListRefresh(GUIN_MH_PAGE_TITLE, { immediate: true });
    if (parsed.matchHistory) {
      dispatchGuinMhSync({
        matchHistoryId: payload.matchHistoryId,
        matchHistory: parsed.matchHistory,
        origin: parsed.origin,
      });
    }
    return { ...parsed, ok: true };
  } catch (e: unknown) {
    const msg = String(
      (e as { message?: string })?.message || (e as { detail?: string })?.detail || '',
    ).trim();
    return { ok: false, message: msg || '매칭 확정에 실패했습니다.' };
  }
}

export function applyGuinMatchFinalizeToItems<T extends Record<string, unknown>>(
  prev: T[],
  payload: GuinMatchFinalizePayload,
  server?: GuinMatchFinalizeServerResponse | null,
): T[] {
  const mh =
    server?.matchHistory && typeof server.matchHistory === 'object'
      ? server.matchHistory
      : null;
  const origin =
    server?.origin && typeof server.origin === 'object' ? server.origin : null;
  const oid = payload.originId;
  const winnerId = payload.matchHistoryId;
  const winnerIds = winnerPairIdSet(winnerId);
  const siblingIds = new Set(payload.siblingMatchHistoryIds);
  const originCompleted = origin ? recruitCompletedSlots(origin) : 0;
  const originTotal = origin ? recruitTotalSlots(origin) : 0;
  const quotaFull = originTotal > 0 && originCompleted >= originTotal;

  let next = prev.map((i) => {
    const id = String(getItemId(i)).trim();
    if (winnerIds.has(id)) {
      if (mh) {
        const mergedMh = preserveRecruitListingIdentityFields(
          {
            ...mh,
            id,
            isMatchHistory: true,
            matchQuotaClosed: false,
            matchLost: false,
          },
          mh,
        ) as unknown as T;
        return mergedMh;
      }
      return i;
    }
    if (siblingIds.has(id)) {
      if (quotaFull) {
        return {
          ...i,
          status: '마감',
          matchQuotaClosed: true,
          isMatching: false,
          matchWindowExpiresAt: undefined,
        } as T;
      }
      return i;
    }
    return i;
  });

  if (mh) {
    const mhId = String(getItemId(mh) || winnerId).trim();
    const idx = next.findIndex((i) => String(getItemId(i)) === mhId);
    if (idx < 0) {
      const mergedMh = preserveRecruitListingIdentityFields(
        { ...mh, id: mhId, isMatchHistory: true },
        mh,
      ) as unknown as T;
      next = [mergedMh, ...next];
    }
  }
  if (origin && oid) {
    const mergedOrigin = preserveRecruitListingIdentityFields(
      { ...origin, id: oid, isMatchHistory: false },
      origin,
    ) as unknown as T;
    const oidx = next.findIndex(
      (i) =>
        !(i as { isMatchHistory?: boolean }).isMatchHistory &&
        String(getItemId(i)) === oid,
    );
    if (oidx >= 0) next[oidx] = mergedOrigin;
    else next = [mergedOrigin, ...next];
  }
  return next;
}
