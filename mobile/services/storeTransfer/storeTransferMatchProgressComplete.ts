/**
 * 부동산 진행완료 — 해당 MH만 status=진행완료. 등록글·다른 진행 유지.
 */
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { ENDPOINTS } from '../api/endpoints';
import { postMatch } from './storeTransferMatchHttp';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './storeTransferRepoAccess';
import { notifyStoreTransferListRefresh } from './storeTransferListRefresh';
import { STORE_TRANSFER_MATCH_TAB_PAGE_TITLE } from './storeTransferMatchHelpers';
import { STORE_TRANSFER_MH_STATUS } from './storeTransferMhStatus';

const STORE_PAGE = STORE_TRANSFER_MATCH_TAB_PAGE_TITLE;

export type StoreTransferProgressCompletePayload = {
  matchHistoryId: string;
  originId: string;
  matchHistoryPatch: Record<string, unknown>;
};

export function buildStoreTransferProgressCompletePayload(
  mhRow: Record<string, unknown>,
): StoreTransferProgressCompletePayload {
  const mhRowId = String(getItemId(mhRow)).trim();
  const oid = String((mhRow as { matchOriginId?: string }).matchOriginId || '').trim();
  if (!mhRowId) throw new Error('MATCH_HISTORY_ID_REQUIRED');
  if (!oid) throw new Error('ORIGIN_ID_REQUIRED');
  const now = Date.now();
  return {
    matchHistoryId: mhRowId,
    originId: oid,
    matchHistoryPatch: {
      id: mhRowId,
      status: STORE_TRANSFER_MH_STATUS.PROGRESS_DONE,
      isMatching: false,
      matchCompletedAt: now,
      storeProgressCompletedAt: now,
      storeProgressCompleteKind: 'progress',
    },
  };
}

export type StoreTransferProgressCompleteServerResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  origin?: Record<string, unknown>;
};

export async function syncStoreTransferProgressCompleteToServer(
  payload: StoreTransferProgressCompletePayload,
): Promise<StoreTransferProgressCompleteServerResponse> {
  const body = await postMatch(
    ENDPOINTS.STORE_TRANSFER.MATCH_COMPLETE,
    {
      mode: 'progress',
      matchHistoryId: payload.matchHistoryId,
      originId: payload.originId,
      matchHistoryPatch: payload.matchHistoryPatch,
    },
  );
  const parsed =
    body && typeof body === 'object'
      ? (body as StoreTransferProgressCompleteServerResponse)
      : { ok: false };
  invalidateJobsListLiveCache(STORE_PAGE);
  invalidateJobsMatchHistoryLiveCache();
  notifyStoreTransferListRefresh(STORE_PAGE, { immediate: true, bustLiveCache: true });
  return parsed;
}
