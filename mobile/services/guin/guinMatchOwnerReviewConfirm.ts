/**
 * 구인 V2 — 등록자 일정 재확인 POST /api/guin/matches/owner-review-confirm
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './guinRepoAccess';
import { GUIN_MH_PAGE_TITLE } from './guinUiCanonical';
import { dispatchGuinMhSync } from './guinMhSyncEvents';

export type GuinMatchOwnerReviewConfirmResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyConfirmed?: boolean;
};

export async function syncGuinMatchOwnerReviewConfirmToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<GuinMatchOwnerReviewConfirmResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.GUIN.MATCH_OWNER_REVIEW_CONFIRM, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('구인');
    safeNotifyJobsListRefresh(GUIN_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('구인', { immediate: true });
    const parsed =
      raw && typeof raw === 'object'
        ? (raw as GuinMatchOwnerReviewConfirmResponse)
        : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchGuinMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncGuinMatchOwnerReviewConfirmToServer]', e);
    return null;
  }
}
