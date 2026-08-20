/**
 * 일당 V2 — 등록자 일정 재확인 POST /api/daily/matches/owner-review-confirm
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './dailyListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './dailyRepoAccess';
import { DAILY_MH_PAGE_TITLE } from './dailyUiCanonical';
import { dispatchDailyMhSync } from './dailyMhSyncEvents';

export type DailyMatchOwnerReviewConfirmResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyConfirmed?: boolean;
};

export async function syncDailyMatchOwnerReviewConfirmToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<DailyMatchOwnerReviewConfirmResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.DAILY_WAGE.MATCH_OWNER_REVIEW_CONFIRM, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('일당');
    safeNotifyJobsListRefresh(DAILY_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('일당', { immediate: true });
    const parsed =
      raw && typeof raw === 'object'
        ? (raw as DailyMatchOwnerReviewConfirmResponse)
        : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchDailyMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncDailyMatchOwnerReviewConfirmToServer]', e);
    return null;
  }
}
