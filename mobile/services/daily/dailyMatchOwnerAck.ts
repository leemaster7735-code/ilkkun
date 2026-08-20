/**
 * 공통 등록자 매칭확정 POST /api/jobs/match-registrant-ack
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

export type DailyMatchOwnerAckResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  alreadyAcked?: boolean;
};

export async function syncDailyMatchOwnerAckToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<DailyMatchOwnerAckResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.DAILY_WAGE.MATCH_REGISTRANT_ACK, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('일당');
    safeNotifyJobsListRefresh(DAILY_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('일당', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as DailyMatchOwnerAckResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchDailyMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncDailyMatchOwnerAckToServer]', e);
    return null;
  }
}
