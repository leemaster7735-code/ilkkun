/**
 * 부동산 매칭 취소 — 신청자·등록자 공용. 등록 원글은 유지, 진행(MH)만 취소.
 */
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { postMatch } from './storeTransferMatchHttp';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './storeTransferRepoAccess';
import { notifyStoreTransferListRefresh } from './storeTransferListRefresh';
import { STORE_TRANSFER_MATCH_TAB_PAGE_TITLE } from './storeTransferMatchHelpers';
import { countActiveStoreTransferProgressForListing } from './storeTransferProgressDisplay';
import {
  filterOutDeletedJobs,
  unmarkJobDeletedLocally,
} from './storeTransferDeletedJobs';

const STORE_PAGE = STORE_TRANSFER_MATCH_TAB_PAGE_TITLE;

const PROGRESS_ONLY_STATUSES = new Set([
  '매칭중',
  '매칭완료',
  '구인중',
  '대기중',
  '일정협의중',
  '매칭확정',
  '확정대기',
  '진행완료',
  '최종완료',
  '타완료',
]);

/** 취소 후에도 목록에 남아야 하는 원글 status */
export function resolveStoreTransferListingStatusAfterCancel(
  listing: Record<string, unknown>,
  remainingActive: number,
): string {
  const preserved = String((listing as { status?: string }).status || '').trim();
  if (preserved && !PROGRESS_ONLY_STATUSES.has(preserved)) return preserved;
  return remainingActive > 0 ? '매칭중' : '등록중';
}

export type StoreTransferMatchCancelPayload = {
  matchHistoryId: string;
  originId: string;
  originPatch: Record<string, unknown>;
};

export function buildStoreTransferMatchCancelPayload(
  mhRow: Record<string, unknown>,
  listing: Record<string, unknown>,
  allMatchRows: ReadonlyArray<Record<string, unknown>>,
): StoreTransferMatchCancelPayload {
  const mhRowId = String(getItemId(mhRow)).trim();
  const oid = String((mhRow as { matchOriginId?: string }).matchOriginId || getItemId(listing)).trim();
  if (!mhRowId) {
    throw new Error('MATCH_HISTORY_ID_REQUIRED');
  }
  if (mhRowId === oid) {
    throw new Error('MATCH_HISTORY_ROW_INVALID');
  }
  const remaining = Math.max(
    0,
    countActiveStoreTransferProgressForListing(allMatchRows, oid) - 1,
  );
  const originPatch: Record<string, unknown> = {
    id: oid,
    remainingActiveCount: remaining,
    __remainingActiveCount: remaining,
    status: resolveStoreTransferListingStatusAfterCancel(listing, remaining),
    isMatching: remaining > 0,
    ...(remaining > 0
      ? {}
      : {
          matchedAt: null,
          matchWindowExpiresAt: null,
          matchRequesterName: null,
          matchRequesterUserId: null,
          matchRequesterRole: null,
          matchedPartner: null,
        }),
  };
  return { matchHistoryId: mhRowId, originId: oid, originPatch };
}

export type StoreTransferMatchCancelServerResponse = {
  ok?: boolean;
  origin?: Record<string, unknown>;
  matchHistoryId?: string;
  cancelled?: boolean;
  matchHistoryIdsToRemove?: string[];
};

export async function syncStoreTransferMatchCancelToServer(
  payload: StoreTransferMatchCancelPayload,
): Promise<StoreTransferMatchCancelServerResponse> {
  let body: unknown;
  try {
    body = await postMatch(
      ENDPOINTS.STORE_TRANSFER.MATCH_CANCEL,
      {
        matchHistoryId: payload.matchHistoryId,
        originId: payload.originId,
        originPatch: payload.originPatch,
      },
    );
  } catch (e) {
    const status = Number((e as { status?: number })?.status ?? 0);
    if (status === 404) {
      body = { ok: true, cancelled: true, origin: payload.originPatch };
    } else {
      throw e;
    }
  }
  const parsed =
    body && typeof body === 'object'
      ? (body as StoreTransferMatchCancelServerResponse)
      : { ok: false };

  unmarkJobDeletedLocally(payload.originId);
  for (const id of [
    payload.matchHistoryId,
    ...(parsed.matchHistoryIdsToRemove || []),
  ]) {
    unmarkJobDeletedLocally(id);
  }

  invalidateJobsListLiveCache(STORE_PAGE);
  invalidateJobsMatchHistoryLiveCache();
  notifyStoreTransferListRefresh(STORE_PAGE, { immediate: true, bustLiveCache: true });
  return parsed;
}

/** 취소 직후 목록 state — 등록 원글 유지, MH·오표시 blocklist 정리 */
export function applyStoreTransferListingAfterProgressCancel<T extends Record<string, unknown>>(
  rows: T[],
  originId: string,
  serverOrigin?: Record<string, unknown> | null,
): T[] {
  return reconcileStoreTransferListingAfterCancel(rows, originId, serverOrigin);
}

/** 목록 state — 취소 후 원글 유지(삭제 차단 오표시 제거) */
export function reconcileStoreTransferListingAfterCancel<T extends Record<string, unknown>>(
  rows: T[],
  originId: string,
  serverOrigin?: Record<string, unknown> | null,
): T[] {
  const oid = String(originId || '').trim();
  if (!oid) return filterOutDeletedJobs(rows);
  const next = rows.map((row) => {
    if (String(getItemId(row)) !== oid) return row;
    if ((row as { isMatchHistory?: boolean }).isMatchHistory) return row;
    return serverOrigin ? ({ ...row, ...serverOrigin, id: oid, isMatchHistory: false } as T) : row;
  });
  return filterOutDeletedJobs(next);
}
