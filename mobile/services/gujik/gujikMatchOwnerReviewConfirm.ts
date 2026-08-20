/**
 * 구직 V2 — 등록자 일정 재확인 POST /api/gujik/matches/owner-review-confirm
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './gujikRepoAccess';
import { SEEKER_MH_PAGE_TITLE } from './gujikUiCanonical';
import { dispatchGujikMhSync } from './gujikMhSyncEvents';

export type GujikMatchOwnerReviewConfirmResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyConfirmed?: boolean;
};

export async function syncGujikMatchOwnerReviewConfirmToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<GujikMatchOwnerReviewConfirmResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.GUJIK.MATCH_OWNER_REVIEW_CONFIRM, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('구직');
    safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('구직', { immediate: true });
    const parsed =
      raw && typeof raw === 'object'
        ? (raw as GujikMatchOwnerReviewConfirmResponse)
        : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchGujikMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncGujikMatchOwnerReviewConfirmToServer]', e);
    return null;
  }
}
