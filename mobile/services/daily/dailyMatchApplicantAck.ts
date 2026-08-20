/**
 * 일당 V2 — 신청자 매칭확정 POST /api/daily/matches/applicant-ack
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

export type DailyMatchApplicantAckResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyAcked?: boolean;
};

export async function syncDailyMatchApplicantAckToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<DailyMatchApplicantAckResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.DAILY_WAGE.MATCH_APPLICANT_ACK, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('일당');
    safeNotifyJobsListRefresh(DAILY_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('일당', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as DailyMatchApplicantAckResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchDailyMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncDailyMatchApplicantAckToServer]', e);
    return null;
  }
}
