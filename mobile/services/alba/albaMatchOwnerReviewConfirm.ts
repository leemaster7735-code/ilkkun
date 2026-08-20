/**
 * 아르바이트 V2 — 등록자 일정 재확인 POST /api/alba/matches/owner-review-confirm
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './albaListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './albaRepoAccess';
import { ALBA_MH_PAGE_TITLE } from './albaUiCanonical';
import { dispatchAlbaMhSync } from './albaMhSyncEvents';

export type AlbaMatchOwnerReviewConfirmResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyConfirmed?: boolean;
};

export async function syncAlbaMatchOwnerReviewConfirmToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<AlbaMatchOwnerReviewConfirmResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.ALBA.MATCH_OWNER_REVIEW_CONFIRM, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('아르바이트');
    safeNotifyJobsListRefresh(ALBA_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('아르바이트', { immediate: true });
    const parsed =
      raw && typeof raw === 'object'
        ? (raw as AlbaMatchOwnerReviewConfirmResponse)
        : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchAlbaMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncAlbaMatchOwnerReviewConfirmToServer]', e);
    return null;
  }
}
