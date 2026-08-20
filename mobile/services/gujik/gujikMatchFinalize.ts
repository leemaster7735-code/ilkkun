/**
 * 공통 신청자 매칭확정(최종) POST /api/jobs/match-finalize
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  isRecruitJobMatchHistoryRow,
  preserveRecruitListingIdentityFields,
  recruitCompletedSlots,
  recruitTotalSlots,
} from './gujikMatchHelpers';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './gujikRepoAccess';
import { SEEKER_MH_PAGE_TITLE } from './gujikUiCanonical';
import { dispatchGujikMhSync } from './gujikMhSyncEvents';
import {
  SEEKER_STATUS,
  SEEKER_LIVE_MATCH_ACTIVE_STATUSES,
} from './gujikUiCanonical';

const ACTIVE_SIBLING_STATUSES = new Set([...SEEKER_LIVE_MATCH_ACTIVE_STATUSES, '']);

function isActiveSiblingMh(row: Record<string, unknown>, winnerId: string): boolean {
  if (!isRecruitJobMatchHistoryRow(row)) return false;
  if (String(getItemId(row)) === winnerId) return false;
  const st = String((row as any).status || '').trim();
  if (
    (row as any).matchLost === true ||
    st === SEEKER_STATUS.FAILED ||
    st === SEEKER_STATUS.ORIGIN_MATCH_COMPLETE ||
    st === SEEKER_STATUS.SEEKER_CONFIRMED
  ) {
    return false;
  }
  return ACTIVE_SIBLING_STATUSES.has(st);
}

export type GujikMatchFinalizeServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistory?: Record<string, unknown>;
  alreadyComplete?: boolean;
  message?: string;
};

export type GujikMatchFinalizePayload = {
  matchHistoryId: string;
  originId: string;
  siblingMatchHistoryIds: string[];
};

export function buildGujikMatchFinalizePayload(
  job: Record<string, unknown>,
  allItems: ReadonlyArray<Record<string, unknown>>,
): GujikMatchFinalizePayload {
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
  payload: GujikMatchFinalizePayload,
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

export async function syncGujikMatchFinalizeToServer(
  payload: GujikMatchFinalizePayload,
  viewer?: { userName?: string },
): Promise<GujikMatchFinalizeServerResponse> {
  try {
    let body: unknown;
    let lastErr: unknown;
    for (const path of [ENDPOINTS.GUJIK.MATCH_FINALIZE]) {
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
        ? (body as GujikMatchFinalizeServerResponse)
        : { ok: false };
    const success =
      parsed?.ok !== false &&
      (!!parsed?.matchHistory || !!parsed?.alreadyComplete || parsed?.ok === true);
    if (!success) {
      return { ...parsed, ok: false };
    }
    invalidateJobsListLiveCache('구직');
    invalidateJobsMatchHistoryLiveCache();
    safeNotifyJobsListRefresh('구직', { immediate: true });
    safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE, { immediate: true });
    if (parsed.matchHistory) {
      dispatchGujikMhSync({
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

export function applyGujikMatchFinalizeToItems<T extends Record<string, unknown>>(
  prev: T[],
  payload: GujikMatchFinalizePayload,
  server?: GujikMatchFinalizeServerResponse | null,
): T[] {
  const mh =
    server?.matchHistory && typeof server.matchHistory === 'object'
      ? server.matchHistory
      : null;
  const origin =
    server?.origin && typeof server.origin === 'object' ? server.origin : null;
  const oid = payload.originId;
  const winnerId = payload.matchHistoryId;
  const siblingIds = new Set(payload.siblingMatchHistoryIds);
  const originCompleted = origin ? recruitCompletedSlots(origin) : 0;
  const originTotal = origin ? recruitTotalSlots(origin) : 0;
  const quotaFull = originTotal > 0 && originCompleted >= originTotal;

  let next = prev
    .map((i) => {
    const id = String(getItemId(i)).trim();
    if (id === winnerId) {
      if (mh) {
        const mergedMh = preserveRecruitListingIdentityFields(
          { ...mh, id, isMatchHistory: true },
          mh,
        ) as unknown as T;
        return mergedMh;
      }
      return i;
    }
    if (siblingIds.has(id)) {
      if (quotaFull) return null;
      return {
        ...i,
        status: '매칭 확정에 실패했습니다.',
        matchLost: true,
        isMatching: false,
        matchedAt: undefined,
        matchWindowExpiresAt: undefined,
      } as T;
    }
    return i;
  })
    .filter((i): i is T => i != null);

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
