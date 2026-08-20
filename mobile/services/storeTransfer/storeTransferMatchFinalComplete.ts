/**
 * 부동산 최종완료 — 선택 MH=최종완료, 동일 원글 다른 진행 MH=타완료.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './storeTransferMatchHttp';
import { isActiveProgressMatchRow } from '../progress/progressMatchTabDateFilter';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './storeTransferRepoAccess';
import { notifyStoreTransferListRefresh } from './storeTransferListRefresh';
import {
  isStoreTransferMatchHistoryRow,
  STORE_TRANSFER_MATCH_TAB_PAGE_TITLE,
} from './storeTransferMatchHelpers';
import { STORE_TRANSFER_MH_STATUS } from './storeTransferMhStatus';

const STORE_PAGE = STORE_TRANSFER_MATCH_TAB_PAGE_TITLE;

export type StoreTransferFinalCompletePayload = {
  matchHistoryId: string;
  originId: string;
  matchHistoryPatch: Record<string, unknown>;
  siblingPatches: Array<{ matchHistoryId: string; patch: Record<string, unknown> }>;
  originPatch: Record<string, unknown>;
};

export function buildStoreTransferFinalCompletePayload(
  selectedMh: Record<string, unknown>,
  listing: Record<string, unknown>,
  allMatchRows: ReadonlyArray<Record<string, unknown>>,
): StoreTransferFinalCompletePayload {
  const mhRowId = String(getItemId(selectedMh)).trim();
  const oid = String(
    (selectedMh as { matchOriginId?: string }).matchOriginId || getItemId(listing) || '',
  ).trim();
  if (!mhRowId) throw new Error('MATCH_HISTORY_ID_REQUIRED');
  if (!oid) throw new Error('ORIGIN_ID_REQUIRED');
  const now = Date.now();
  const siblingPatches: StoreTransferFinalCompletePayload['siblingPatches'] = [];
  for (const row of allMatchRows) {
    if (!isStoreTransferMatchHistoryRow(row)) continue;
    if (String((row as { matchOriginId?: string }).matchOriginId || '').trim() !== oid) continue;
    const id = String(getItemId(row)).trim();
    if (!id || id === mhRowId) continue;
    if (!isActiveProgressMatchRow(row) && String((row as { status?: string }).status || '') !== STORE_TRANSFER_MH_STATUS.PROGRESS_DONE) {
      continue;
    }
    siblingPatches.push({
      matchHistoryId: id,
      patch: {
        id,
        status: STORE_TRANSFER_MH_STATUS.OTHER_DONE,
        isMatching: false,
        matchCompletedAt: now,
        storeProgressCompletedAt: now,
        storeProgressCompleteKind: 'other',
        storeFinalBlocked: true,
      },
    });
  }
  return {
    matchHistoryId: mhRowId,
    originId: oid,
    matchHistoryPatch: {
      id: mhRowId,
      status: STORE_TRANSFER_MH_STATUS.FINAL_DONE,
      isMatching: false,
      matchCompletedAt: now,
      storeProgressCompletedAt: now,
      storeProgressCompleteKind: 'final',
    },
    siblingPatches,
    originPatch: {
      id: oid,
      status: STORE_TRANSFER_MH_STATUS.FINAL_DONE,
      isMatching: false,
      matchCompletedAt: now,
      remainingActiveCount: 0,
      __remainingActiveCount: 0,
    },
  };
}

export type StoreTransferFinalCompleteServerResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  siblings?: Record<string, unknown>[];
  origin?: Record<string, unknown>;
};

export async function syncStoreTransferFinalCompleteToServer(
  payload: StoreTransferFinalCompletePayload,
): Promise<StoreTransferFinalCompleteServerResponse> {
  const body = await postMatch(
    ENDPOINTS.STORE_TRANSFER.MATCH_COMPLETE,
    {
      mode: 'final',
      matchHistoryId: payload.matchHistoryId,
      originId: payload.originId,
      matchHistoryPatch: payload.matchHistoryPatch,
      siblingPatches: payload.siblingPatches,
      originPatch: payload.originPatch,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as StoreTransferFinalCompleteServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache(STORE_PAGE);
  invalidateJobsMatchHistoryLiveCache();
  notifyStoreTransferListRefresh(STORE_PAGE, { immediate: true, bustLiveCache: true });
  return parsed;
}
