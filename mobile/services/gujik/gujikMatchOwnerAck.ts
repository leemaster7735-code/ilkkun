/**
 * 공통 등록자 매칭확정 POST /api/jobs/match-registrant-ack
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

export type GujikMatchOwnerAckResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  alreadyAcked?: boolean;
};

export async function syncGujikMatchOwnerAckToServer(
  matchHistoryRow: Record<string, unknown>,
): Promise<GujikMatchOwnerAckResponse | null> {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  try {
    const body = { matchHistoryId: mhId };
    const raw = await httpClient(ENDPOINTS.GUJIK.MATCH_REGISTRANT_ACK, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('구직');
    safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('구직', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as GujikMatchOwnerAckResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchGujikMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncGujikMatchOwnerAckToServer]', e);
    return null;
  }
}
